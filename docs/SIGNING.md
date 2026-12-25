# Signing and secrets

One upload key per game. Play App Signing is on, so Google holds the app signing key and we only hold the upload key.

## Secret names (same in every repo)
| Secret | What |
|---|---|
| `UPLOAD_KEYSTORE_BASE64` | The upload keystore (PKCS12 `.p12`), base64 on one line |
| `UPLOAD_KEYSTORE_PASSWORD` | Keystore password (32+ random printable characters) |
| `UPLOAD_KEY_ALIAS` | Key alias, e.g. `<gamename>-upload` |
| `UPLOAD_KEY_PASSWORD` | Key password (same as the keystore password for PKCS12) |
| `PLAY_SERVICE_ACCOUNT_JSON` | Play Console service account JSON (Release manager on this app only) |

Unity games also need `UNITY_LICENSE`, `UNITY_EMAIL`, `UNITY_PASSWORD` (game-ci).

Never put a key file, password or token in the repo. `.gitignore` blocks `*.jks`, `*.keystore`, `*.p12`.

## Create the upload key (once per game)
1. In a password manager, generate a 32+ character password. Save it as `UPLOAD_KEYSTORE_PASSWORD` and `UPLOAD_KEY_PASSWORD`. Save the alias as `UPLOAD_KEY_ALIAS`.
2. Actions → **0. Create upload key** → Run. Download the artifact within a day.
3. Keep `upload.p12` in your vault. Put the contents of `upload-base64.txt` in `UPLOAD_KEYSTORE_BASE64`.
4. In Play Console, create the app with Play App Signing on; the first AAB you upload registers this upload key.

Or locally: `tools/release/create-upload-key.sh <folder outside the repo>`.

## Test key
Test APKs are signed with a throwaway key made by the workflow and kept only in the Actions cache (`studio-test-key-v1`). If the cache expires (7 days unused), a new key is made and an old Test build must be uninstalled once. The workflow log prints its SHA-1 for Play Games / Firebase test credentials.

## Service account for uploads
Google Cloud → create a service account → JSON key → Play Console → Users and permissions → invite its email with release rights for this app → paste the JSON into `PLAY_SERVICE_ACCOUNT_JSON`.
