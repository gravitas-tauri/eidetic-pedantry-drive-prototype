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

Follow the [manual OAuth setup](terraform/oauth.md) to configure and verify Google Drive access.

## GitHub Pages

Publish main from /docs through Settings → Pages → Deploy from a branch.
Open https://gravitas-tauri.github.io/eidetic-pedantry-drive-prototype/ in Safari and follow the [experiment](LOCAL.md#experiment).
The [local server](LOCAL.md) is optional. It reads CLIENT_ID independently of the published configuration.

## Continuity experiment

The iPhone Home Screen baseline passed interactive connection, write and verification,
latest sample read and forgetting access. Repeat on iPad separately.

1. Connect and enable **Test continuity**. This opts the installed app into automatic
   checks across launches. Verify a successful Drive check before continuing.
2. Switch apps and return. Then go offline and online with the app open.
   A successful retained check means Drive accepted existing access.
3. Choose **Simulate expiry**. This discards only in-memory access. A delayed
   request tests recovery outside the tap. Also leave the app open past actual expiry.
4. Terminate and reopen online, then repeat the next day. Look for a new launch
   in the activity log. A suspended app may resume without a new launch.
5. Without access, try Google once with prompt=none per trigger. Record blocked
   windows, unsuccessful callbacks and timeouts. Use **Reconnect** for a user-
   initiated attempt with the default account, or **Connect Google Drive** to choose.
   Confirm each result with a fresh Drive request. No automatic writes.
6. Record the OS version and whether you saw no window, a flashing window,
   account selection, sign-in or consent. A successful automatic request alone
   cannot establish what appeared on screen. Google may require a user gesture.
7. Forgetting access stops automatic checks. Google permission remains.
   Clear the local check history after testing. It holds only timings and outcomes.

Offline cold starts are outside this experiment. The page and Google library need
a network connection to load. Use one window and one test account per run.

## Concurrent writes

Open the prototype on its registered HTTPS origin or [localhost](LOCAL.md).
Use a disposable test account. Turn off continuity, connect and select **Run concurrent writes** once.
Keep the page foregrounded. Copy the run log before reloading and record OS, browser and launch mode.
The log contains timing, synthetic history labels, HTTP outcomes and run-local aliases.
The experiment leaves up to 19 small hidden JSON files per run. It never updates an existing sample.

One page issues independent reads and uploads. The control demonstrates a lost update.
Two first-creation trials run before the validator probe so browser restrictions cannot hide their results.
If Drive ignores a deliberately wrong If-Match header or no strong media ETag is visible,
the page skips dependent cases. Otherwise it tests stale writes in both orders,
ten overlapping pairs, merge retries and recovery from a simulated lost acknowledgement.
A network error is inconclusive. Inspect the browser console for CORS failures.
No second device or timed taps are needed.

Run the offline simulations with `node --test smoke.mjs concurrency.test.mjs`.
