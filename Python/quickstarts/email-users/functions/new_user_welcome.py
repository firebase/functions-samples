# Copyright 2026 Google LLC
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

# [START sendWelcomeEmail]
# [START onCreateImport]
from firebase_functions import identity_fn
# [END onCreateImport]
from firebase_functions import logger
from utils.my_email_service import EMAIL_API_KEY, send_welcome_email


# [START onCreateTrigger]
@identity_fn.on_user_created(secrets=[EMAIL_API_KEY])
def new_user_welcome(event: identity_fn.AuthEvent) -> None:
    """Sends a welcome email when a new user signs up."""
# [END onCreateTrigger]
    # [START eventAttributes]
    user = event.data
    uid = user.uid
    email = user.email
    display_name = user.display_name
    # [END eventAttributes]

    if not email:
        logger.info(f"User {uid} does not have an email address.")
        return

    send_welcome_email(email, display_name)
# [END sendWelcomeEmail]
