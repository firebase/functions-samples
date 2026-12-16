# Copyright 2023 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

from datetime import datetime, timedelta

from firebase_admin import auth, firestore, functions, initialize_app
from firebase_functions import https_fn, identity_fn, tasks_fn

import google.cloud.firestore
import google.oauth2.credentials
import googleapiclient.discovery

initialize_app()


# [START savegoogletoken]
@identity_fn.before_user_created()
def savegoogletoken(
    event: identity_fn.AuthBlockingEvent,
) -> identity_fn.BeforeCreateResponse | None:
    """During sign-up, save the Google OAuth2 access token and queue up a task
    to schedule an onboarding session on the user's Google Calendar.

    You will only get an access token if you enabled it in your project's blocking
    functions settings in the Firebase console:

    https://console.firebase.google.com/project/_/authentication/settings
    """
    if event.credential is not None and event.credential.provider_id == "google.com":
        print(f"Signed in with {event.credential.provider_id}. Saving access token.")

        firestore_client: google.cloud.firestore.Client = firestore.client()
        doc_ref = firestore_client.collection("user_info").document(event.data.uid)
        doc_ref.set({"calendar_access_token": event.credential.access_token}, merge=True)

        task_queue = functions.task_queue("scheduleonboarding")
        task_options = functions.TaskOptions(schedule_delay_seconds=60)
        task_queue.enqueue({"data": {"uid": event.data.uid}}, task_options)
# [END savegoogletoken]


# [START scheduleonboarding]
@tasks_fn.on_task_dispatched()
def scheduleonboarding(request: tasks_fn.CallableRequest) -> str:
    """Add an onboarding event to a user's Google Calendar.

    Retrieves and deletes the access token that was saved to Cloud Firestore.
    """

    if "uid" not in request.data:
        raise https_fn.HttpsError(
            code=https_fn.FunctionsErrorCode.INVALID_ARGUMENT, message="No user specified."
        )
    uid = request.data["uid"]

    user_record: auth.UserRecord = auth.get_user(uid)
    if user_record.email is None:
        raise https_fn.HttpsError(
            code=https_fn.FunctionsErrorCode.INVALID_ARGUMENT,
            message="No email address on record.",
        )

    firestore_client: google.cloud.firestore.Client = firestore.client()
    user_info = firestore_client.collection("user_info").document(uid).get().to_dict()
    if not isinstance(user_info, dict) or "calendar_access_token" not in user_info:
        raise https_fn.HttpsError(
            code=https_fn.FunctionsErrorCode.PERMISSION_DENIED,
            message="No Google OAuth token found.",
        )
    calendar_access_token = user_info["calendar_access_token"]
    firestore_client.collection("user_info").document(uid).update(
        {"calendar_access_token": google.cloud.firestore.DELETE_FIELD}
    )

    google_credentials = google.oauth2.credentials.Credentials(token=calendar_access_token)

    calendar_client = googleapiclient.discovery.build(
        "calendar", "v3", credentials=google_credentials
    )
    calendar_event = {
        "summary": "Onboarding with ExampleCo",
        "location": "Video call",
        "description": "Walk through onboarding tasks with an ExampleCo engineer.",
        "start": {
            "dateTime": (datetime.now() + timedelta(days=3)).isoformat(),
            "timeZone": "America/Los_Angeles",
        },
        "end": {
            "dateTime": (datetime.now() + timedelta(days=3, hours=1)).isoformat(),
            "timeZone": "America/Los_Angeles",
        },
        "attendees": [{"email": user_record.email}, {"email": "onboarding@example.com"}],
    }
    calendar_client.events().insert(calendarId="primary", body=calendar_event).execute()

    return "Success"
# [END scheduleonboarding]
