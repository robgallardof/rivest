# Local profile protection design

Profiles currently separate preferences. Requests, environments and response history remain workspace data, so switching profiles provides no access boundary.

The protected-profile implementation should store each profile's workspace in a native, private repository. Encrypt the workspace and credentials with an authenticated, randomly generated data key. Wrap that key using the OS credential store or a passphrase-derived key. Use a PIN as an activation secret only when the OS protector can enforce attempt limits. Avoid persisting PINs, credentials, TOTP seeds or recovery codes in frontend storage, logs or ordinary exports.

Setup should offer three clear modes: no lock, device-backed PIN, or Authenticator verification in addition to a device-backed unlock. Enroll Authenticator by verifying a code before activation and show one-time recovery codes once. Recovery should reset the lock after verification of a recovery code, with no plaintext reminder and no network account. Explain that losing all unlock methods and recovery material makes the encrypted workspace unrecoverable.

Test profile switching with pending requests, idle locking, retry limits across restarts, rejected replay and clock skew, one-time recovery consumption, migration of existing workspaces, and backup restoration. Normal profile exports should continue to contain preferences only. Use a separate encrypted export for protected workspace backups.

References: [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) and [Authenticator Event Management](https://pages.nist.gov/800-63-4/sp800-63b/events/).
