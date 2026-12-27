# eidetic-pedantry-drive-prototype
Prototype offline storage for eidetic-pedantry

## Google Cloud

Use an individually assigned Google identity with MFA and permission to create a project.
Use a separate disposable project for this experiment. From the submodule root run

```sh
gcloud auth application-default login
terraform -chdir=terraform init
terraform -chdir=terraform plan -var='project_id=your-unique-project-id' -out=prototype.tfplan
terraform -chdir=terraform apply prototype.tfplan
```

Review the plan before applying. For an organization, also pass `-var='org_id=123456789'` with its actual ID at plan time.
Keep local state and plans private. The project has deletion protection. No billing account is attached.

The pinned Google provider lacks a Google Auth Platform web client resource.
In the new project, set the external audience to Testing, configure branding and contact details, add test accounts and request only `https://www.googleapis.com/auth/drive.appdata`.
Create a Web application client with JavaScript origin `https://gravitas-tauri.github.io`. This origin is shared across the organization's Pages sites. Use only synthetic data.
Put only the public client ID in docs/config.json as a quoted JSON string. Never publish a secret.

## GitHub Pages

Publish main from /docs through Settings → Pages → Deploy from a branch.
Open https://gravitas-tauri.github.io/eidetic-pedantry-drive-prototype/ in Safari and follow the [experiment](LOCAL.md#experiment).
The [local server](LOCAL.md) is optional. It reads CLIENT_ID independently of the published configuration.
