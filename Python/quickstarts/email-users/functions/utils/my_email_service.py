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

# [START myEmailService]
from firebase_functions import logger
from firebase_functions.params import SecretParam
import resend

EMAIL_API_KEY = SecretParam("EMAIL_API_KEY")


def send_email(to: str, subject: str, text: str) -> None:
    """Sends an email using the Resend API."""
    logger.info("Sending email", to=to, subject=subject, text=text)
    if not to:
        raise ValueError("Missing email address.")
    api_key = EMAIL_API_KEY.value
    if not api_key:
        raise ValueError("Missing EMAIL_API_KEY secret.")
    resend.api_key = api_key
    resend.Emails.send(
        {
            "from": "My Firebase demo <onboarding@resend.dev>",
            "to": [to],
            "subject": subject,
            "text": text,
        }
    )


def send_welcome_email(
    email: str | None,
    display_name: str | None = None,
    tenant_id: str | None = None,
) -> None:
    """Sends a welcome email to a new user."""
    if not email:
        return
    greeting = f"Hello member of {tenant_id}" if tenant_id else "Hey"
    name = f" {display_name}" if display_name else ""
    send_email(to=email, subject="Welcome!", text=f"{greeting}{name}, welcome!")
    logger.info("New welcome email sent to:", email)


def send_goodbye_email(
    email: str | None,
    display_name: str | None = None,
    tenant_id: str | None = None,
) -> None:
    """Sends an account deletion confirmation email to a user."""
    if not email:
        return
    greeting = f"Goodbye member of {tenant_id}" if tenant_id else "Bye"
    name = f" {display_name}" if display_name else ""
    send_email(
        to=email,
        subject="Bye!",
        text=f"{greeting}{name}! We confirm that we have deleted your My Firebase demo account.",
    )
    logger.info("Account deletion confirmation email sent to:", email)
# [END myEmailService]
