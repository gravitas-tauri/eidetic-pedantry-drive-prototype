# Drive connection experiment

Run from the submodule root with Node 24 or later. No npm installation required.
Use a dedicated test origin, Google Cloud project and test account. The prototype loads Google's browser library on startup only with a configured client ID. Google access requires internet even on Wi-Fi.

## Mac

1. Use the [Terraform project](README.md#google-cloud). Configure Google Auth Platform branding and External audience in Testing. Add the test account and request only `https://www.googleapis.com/auth/drive.appdata`.
2. Create a Web application OAuth client. Register `http://localhost:8787` under authorised JavaScript origins. No redirect URI or client secret is needed for this popup test.
3. Run the command below with the public ID and open http://localhost:8787. Without CLIENT_ID the server provides a layout and configuration check only. Stop with Control-C before restarting.

```sh
CLIENT_ID='your-id.apps.googleusercontent.com' node server.mjs
```

## iPhone or iPad on the same Wi-Fi

Use a dedicated hostname under a domain you control. Replace the examples below.

1. Reserve the Mac's Wi-Fi address in the router. Configure local DNS to resolve drive-test.example.com to that address on the phone. No public inbound traffic or port forwarding is needed.
2. Obtain a certificate for that name trusted by iOS, for example through DNS validation with a public certificate authority. Keep the full certificate chain and private key outside the repository. Never copy the private key to the phone.
3. Register the exact HTTPS origin including port in the same Google web client. Raw LAN IPs and .local names are unsuitable for [Google origin validation](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow#origin-validation).
4. Start the server on the Mac's actual Wi-Fi address. Allow incoming connections on the trusted LAN if prompted.

```sh
ORIGIN=https://drive-test.example.com:8787 LAN_IP=192.168.1.20 \
CERT="$HOME/certs/fullchain.pem" KEY="$HOME/certs/privkey.pem" \
CLIENT_ID='your-id.apps.googleusercontent.com' node server.mjs
```

5. Open the registered HTTPS URL in Safari. Resolve any certificate warnings before testing. Use Share → Add to Home Screen with Open as Web App enabled where offered. Launch from the icon and check for Standalone.

## Experiment

- In Safari connect and write. Record the verified random ID. Launch standalone, connect to the same account and read the latest sample. Compare IDs. Repeat in reverse and on iPad.
- Record OS version, launch mode, whether the popup returns, consent prompts and outcomes. Cancel and retry. Switch apps and come back. Try reading offline and again online.
- Leave open until expiry, then try reconnecting. Terminate and reopen separately. Access lives in page memory only. Forget clears that memory without revoking consent. This tests interactive reconnection only. It cannot establish unattended renewal or offline launch.
- Each write leaves a new tiny hidden text file. Use only a disposable project. Remove its hidden data through Drive settings under Manage apps where available and revoke its Google account connection after testing.
- Run `node --test smoke.mjs` for a simulated round trip. It uses fake browser and Drive responses. Real device verification is separate.

[Google browser token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model) · [Drive application data](https://developers.google.com/workspace/drive/api/guides/appdata)
