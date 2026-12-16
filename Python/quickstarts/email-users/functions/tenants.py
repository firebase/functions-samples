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

# [START multitenancy]
# [START multitenancyImports]
from firebase_functions import identity_fn, params
# [END multitenancyImports]
from utils.my_email_service import EMAIL_API_KEY, send_welcome_email


# [START sendWelcomeEmailToTenant]
# [START sendWelcomeEmailToTenantTrigger]
@identity_fn.on_user_created(
    secrets=[EMAIL_API_KEY],
    # Only trigger when a user is a member of this tenant
    tenant_id="my-tenant-id",
)
def send_welcome_email_to_tenant(event: identity_fn.AuthEvent) -> None:
    """Sends a welcome email scoped to a specific tenant in Identity Platform."""
# [END sendWelcomeEmailToTenantTrigger]
    user = event.data
    # Customize the email for this tenant
    send_welcome_email(user.email, user.display_name, event.tenant_id)
# [END sendWelcomeEmailToTenant]


# [START sendWelcomeEmailNoTenant]
# [START sendWelcomeEmailNoTenantTrigger]
@identity_fn.on_user_created(
    secrets=[EMAIL_API_KEY],
    # Only trigger when a user is NOT a member of a tenant
    tenant_id=identity_fn.IS_NOT_TENANT,
)
def send_welcome_email_no_tenant(event: identity_fn.AuthEvent) -> None:
    """Sends a welcome email only to users not associated with any tenant."""
# [END sendWelcomeEmailNoTenantTrigger]
    user = event.data
    # Send a generic welcome email
    send_welcome_email(user.email, user.display_name)
# [END sendWelcomeEmailNoTenant]


# [START sendWelcomeEmailToParamTenant]
TENANT_ID = params.StringParam("TENANT_ID", default="my-tenant-id")


# [START sendWelcomeEmailToParamTenantTrigger]
@identity_fn.on_user_created(
    secrets=[EMAIL_API_KEY],
    tenant_id=TENANT_ID,
)
def send_welcome_email_to_param_tenant(event: identity_fn.AuthEvent) -> None:
    """Sends a welcome email scoped to a parameterized tenant ID."""
# [END sendWelcomeEmailToParamTenantTrigger]
    user = event.data
    send_welcome_email(user.email, user.display_name, event.tenant_id)
# [END sendWelcomeEmailToParamTenant]
# [END multitenancy]
