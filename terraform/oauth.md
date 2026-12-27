# Manual OAuth configuration

Terraform creates the project and enables the Drive API. The pinned Google
provider cannot manage these Google Auth Platform settings. Check them after
recreating the project or changing the hosting origin. A clean Terraform plan
does not verify them.

## Configure the project

Open [Google Auth Platform](https://console.cloud.google.com/auth/overview?project=gt-eidetic-drive-prototype).
Select the project created by Terraform (currently `gt-eidetic-drive-prototype`).
Choose **Get started** for a new configuration. For an existing setup, check
each section and reuse the existing client.

1. **Branding** — name the app **Eidetic Pedantry Drive Prototype**. Choose a monitored support email and enter a developer contact email.
2. **Audience** — choose **External**, keep **Testing** and add each participating Google account under **Test users**. Keep addresses out of Git.
3. **Data Access** — select **Add or remove scopes**, add only `https://www.googleapis.com/auth/drive.appdata` and save.
4. **Clients** — create or edit the **Web application** named **Eidetic Drive Prototype**. Save both authorised JavaScript origins below. Leave redirect URIs empty for the popup flow.

| Environment | JavaScript origin |
| --- | --- |
| Local server | `http://localhost:8787` |
| GitHub Pages | `https://gravitas-tauri.github.io` |

Omit paths and trailing slashes. All Pages sites on this hostname share
the origin. Use synthetic data only.

## Connect and verify

- Compare the public client ID with [the Pages configuration](../docs/config.json).
  For a replacement client, update the quoted JSON string and redeploy Pages.
  Never publish a client secret, access token or Terraform credentials.
- Set `CLIENT_ID` to the same public ID for the [local server](../LOCAL.md#mac).
- Open the [deployed prototype](https://gravitas-tauri.github.io/eidetic-pedantry-drive-prototype/).
  Connect with a listed test account. Confirm the app name and requested Drive access.
  Write and verify a sample, then read the same ID from the installed app
  using the same account. Follow the [device checks](../LOCAL.md#experiment).
- For an origin mismatch, compare the displayed origin with the saved client settings.
  For access denied, check the selected account and test user list.
