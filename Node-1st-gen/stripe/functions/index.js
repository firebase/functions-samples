/**
 * Copyright 2020 Google Inc. All Rights Reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
"use strict";

const functions = require("firebase-functions/v1");
const {onInit} = require("firebase-functions/v1");
const {defineSecret} = require("firebase-functions/params");
const {initializeApp} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");
initializeApp();
const {Logging} = require("@google-cloud/logging");
const logging = new Logging({
  projectId: process.env.GCLOUD_PROJECT,
});

const Stripe = require("stripe");
const stripeSecret = defineSecret("STRIPE_SECRET");

let stripe;
onInit(() => {
  stripe = new Stripe(stripeSecret.value(), {
    apiVersion: "2026-08-26.dahlia",
  });
});

/**
 * When a user is created, create a Stripe customer object for them.
 *
 * @see https://stripe.com/docs/payments/save-and-reuse#web-create-customer
 */
exports.createStripeCustomer = functions
  .runWith({secrets: [stripeSecret]})
  .auth.user()
  .onCreate(async (user) => {
    const customer = await stripe.customers.create({email: user.email});
    const intent = await stripe.setupIntents.create({
      customer: customer.id,
    });
    await getFirestore().collection("stripe_customers").doc(user.uid).set({
      customer_id: customer.id,
      setup_secret: intent.client_secret,
    });
    return;
  });

/**
 * When adding the payment method ID on the client,
 * this function is triggered to retrieve the payment method details.
 */
exports.addPaymentMethodDetails = functions
  .runWith({secrets: [stripeSecret]})
  .firestore.document("/stripe_customers/{userId}/payment_methods/{pushId}")
  .onCreate(async (snap, context) => {
    try {
      const paymentMethodId = snap.data().id;
      const paymentMethod =
        await stripe.paymentMethods.retrieve(paymentMethodId);
      await snap.ref.set(paymentMethod);
      // Look up the Stripe customer id.
      const customer = (await snap.ref.parent.parent.get()).data().customer_id;
      // Create a new SetupIntent so the customer can add a new method next time.
      const intent = await stripe.setupIntents.create({
        customer,
      });
      await snap.ref.parent.parent.set(
        {
          setup_secret: intent.client_secret,
        },
        {merge: true},
      );
      return;
    } catch (error) {
      await snap.ref.set({error: userFacingMessage(error)}, {merge: true});
      await reportError(error, {user: context.params.userId});
    }
  });

/**
 * When a payment document is written on the client,
 * this function is triggered to create the payment in Stripe.
 *
 * @see https://stripe.com/docs/payments/save-and-reuse#web-create-payment-intent-off-session
 */

// [START chargecustomer]

exports.createStripePayment = functions
  .runWith({secrets: [stripeSecret]})
  .firestore.document("stripe_customers/{userId}/payments/{pushId}")
  .onCreate(async (snap, context) => {
    const {amount, currency, payment_method} = snap.data();
    try {
      // Look up the Stripe customer id.
      const customer = (await snap.ref.parent.parent.get()).data().customer_id;
      // Create a charge using the pushId as the idempotency key
      // to protect against double charges.
      const idempotencyKey = context.params.pushId;
      const payment = await stripe.paymentIntents.create(
        {
          amount,
          currency,
          customer,
          payment_method,
          off_session: false,
          confirm: true,
          confirmation_method: "manual",
        },
        {idempotencyKey},
      );
      // If the result is successful, write it back to the database.
      await snap.ref.set(payment);
    } catch (error) {
      // We want to capture errors and render them in a user-friendly way, while
      // still logging an exception to Error Reporting.
      functions.logger.log(error);
      await snap.ref.set({error: userFacingMessage(error)}, {merge: true});
      await reportError(error, {user: context.params.userId});
    }
  });

// [END chargecustomer]

/**
 * When 3D Secure is performed, we need to reconfirm the payment
 * after authentication has been performed.
 *
 * @see https://stripe.com/docs/payments/accept-a-payment-synchronously#web-confirm-payment
 */
exports.confirmStripePayment = functions
  .runWith({secrets: [stripeSecret]})
  .firestore.document("stripe_customers/{userId}/payments/{pushId}")
  .onUpdate(async (change, context) => {
    if (change.after.data().status === "requires_confirmation") {
      const payment = await stripe.paymentIntents.confirm(
        change.after.data().id,
      );
      change.after.ref.set(payment);
    }
  });

/**
 * When a user deletes their account, clean up after them
 */
exports.cleanupUser = functions
  .runWith({secrets: [stripeSecret]})
  .auth.user()
  .onDelete(async (user) => {
    const dbRef = getFirestore().collection("stripe_customers");
    const customer = (await dbRef.doc(user.uid).get()).data();
    await stripe.customers.del(customer.customer_id);
    // Delete the customers payments & payment methods in firestore.
    const batch = getFirestore().batch();
    const paymetsMethodsSnapshot = await dbRef
      .doc(user.uid)
      .collection("payment_methods")
      .get();
    paymetsMethodsSnapshot.forEach((snap) => batch.delete(snap.ref));
    const paymentsSnapshot = await dbRef
      .doc(user.uid)
      .collection("payments")
      .get();
    paymentsSnapshot.forEach((snap) => batch.delete(snap.ref));

    await batch.commit();

    await dbRef.doc(user.uid).delete();
    return;
  });

/**
 * To keep on top of errors, we should raise a verbose error report with Error Reporting rather
 * than simply relying on functions.logger.error. This will calculate users affected + send you email
 * alerts, if you've opted into receiving them.
 */

// [START reporterror]

function reportError(err, context = {}) {
  // This is the name of the log stream that will receive the log
  // entry. This name can be any valid log stream name, but must contain "err"
  // in order for the error to be picked up by Error Reporting.
  const logName = "errors";
  const log = logging.log(logName);

  // The name of the function, as set by the Cloud Functions runtime.
  // https://cloud.google.com/functions/docs/configuring/env-var#newer_runtimes
  const functionName = process.env.K_SERVICE;

  // https://cloud.google.com/logging/docs/api/ref_v2beta1/rest/v2beta1/MonitoredResource
  const metadata = {
    resource: {
      type: "cloud_function",
      labels: {function_name: functionName},
    },
  };

  // https://cloud.google.com/error-reporting/reference/rest/v1beta1/ErrorEvent
  const errorEvent = {
    message: err.stack,
    serviceContext: {
      service: functionName,
      resourceType: "cloud_function",
    },
    context: context,
  };

  // Write the error log entry
  return new Promise((resolve, reject) => {
    log.write(log.entry(metadata, errorEvent), (error) => {
      if (error) {
        return reject(error);
      }
      return resolve(undefined);
    });
  });
}

// [END reporterror]

/**
 * Sanitize the error message for the user.
 */
function userFacingMessage(error) {
  return error.type
    ? error.message
    : "An error occurred, developers have been alerted";
}
