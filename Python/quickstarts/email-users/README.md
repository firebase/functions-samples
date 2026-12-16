# Firebase SDK for Cloud Functions Quickstart - Auth triggers

This quickstart demonstrates how to set up 2nd gen Auth-triggered Cloud Functions using the **Firebase SDK for Cloud Functions for Python** (`firebase-functions >= 0.7.0`) and [Resend](https://resend.com/).

## Introduction

This sample deploys 2nd gen Auth-triggered functions that send a welcome email when a new user signs up and a goodbye email when a user account is deleted.

- [Read more about Cloud Functions for Firebase](https://firebase.google.com/docs/functions/)
- [Read more about Firebase Authentication triggers](https://firebase.google.com/docs/functions/auth-events)
- [Read more about the Firebase Local Emulator Suite](https://firebase.google.com/docs/emulator-suite)
- [Connect Cloud Functions to the Emulator](https://firebase.google.com/docs/emulator-suite/connect_functions)

## Functions Code

The functions are organized into separate modules for self-contained documentation snippets:

- [functions/new_user_welcome.py](functions/new_user_welcome.py): `new_user_welcome` triggers on all user creations across the project (default project and all tenants).
- [functions/deleted_user_farewell.py](functions/deleted_user_farewell.py): `deleted_user_farewell` triggers when any user account is deleted.
- [functions/tenants.py](functions/tenants.py): Multi-tenancy examples:
  - `send_welcome_email_to_tenant`: Scoped to users in a specific Identity Platform tenant using `tenant_id="my-tenant-id"`.
  - `send_welcome_email_no_tenant`: Triggers only for users not associated with any tenant using `tenant_id=identity_fn.IS_NOT_TENANT`.
  - `send_welcome_email_to_param_tenant`: Scoped to a tenant configured with `params.StringParam("TENANT_ID", default="my-tenant-id")`.
- [functions/utils/my_email_service.py](functions/utils/my_email_service.py): Declares the `EMAIL_API_KEY` secret and provides the `send_email`, `send_welcome_email`, and `send_goodbye_email` helpers using Resend.
- [functions/main.py](functions/main.py): Entry point re-exporting all function triggers.

Dependencies are listed in [functions/requirements.txt](functions/requirements.txt).

## Prerequisites

- Python 3.11 or later (Python 3.10 is deprecated but supported through April 2027).
- [Firebase CLI](https://firebase.google.com/docs/cli) v15.34.1 or later for local emulation of 2nd gen Auth triggers.

## Set up the sample

1. Clone or download this repo and navigate to `Python/quickstarts/email-users`:
   ```bash
   cd Python/quickstarts/email-users
   ```
2. Create a virtual environment and install dependencies:
   ```bash
   cd functions
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   cd ..
   ```
3. Set your Resend API key for local development in `functions/.secret.local` (the emulator reads [secret values](https://firebase.google.com/docs/functions/config-env#secrets_and_credentials_in_the_emulator) from that file):
   ```bash
   EMAIL_API_KEY="re_123456789"
   ```
   > You can obtain a free API key from [Resend](https://resend.com/api-keys).
4. *(Optional)* Override the `TENANT_ID` parameter for `send_welcome_email_to_param_tenant` in `functions/.env.local` (defaults to `my-tenant-id`):
   ```bash
   TENANT_ID="my-tenant-id"
   ```

## Run locally with the Firebase Emulator Suite

The [Firebase Local Emulator Suite](https://firebase.google.com/docs/emulator-suite) lets you test Auth triggers and create or delete users directly in the Emulator UI without deploying to a live project.

1. Start the emulators:
   ```bash
   firebase emulators:start
   ```
2. Open the **Emulator Suite UI** in your browser at [http://localhost:4000](http://localhost:4000) (or the port printed in your terminal).
3. Navigate to the **Authentication** tab.
4. **Trigger `new_user_welcome`**: Click **Add user**, enter an email address and display name, and click **Save**.
5. **Trigger `deleted_user_farewell`**: Select the user you just created and click **Delete user**.
6. View the logs in the **Logs** tab of the Emulator Suite UI or in your terminal:
   > `New welcome email sent to: user@example.com`  
   > `Account deletion confirmation email sent to: user@example.com`

## Deploy to production

To deploy the functions to a live Firebase project:

1. Configure your Firebase project:
   ```bash
   firebase use --add
   ```
2. Set your Resend API key as a Cloud Secret:
   ```bash
   firebase functions:secrets:set EMAIL_API_KEY
   ```
3. Deploy the functions:
   ```bash
   firebase deploy --only functions
   ```

## Contributing

We'd love for you to contribute to the project. Before doing so, please read our [Contributor guide](../../../CONTRIBUTING.md).

## License

© Google, 2026. Licensed under an [Apache-2](../../../LICENSE) license.
