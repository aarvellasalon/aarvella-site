<?php
declare(strict_types=1);

/**
 * Copy this file to api/config/mail.php (gitignored) on the server and fill
 * it in. Used by api/careers/apply.php; the form cannot send without it.
 */

return [
    /* Inbox that receives job applications. */
    'careers_recipient' => '',

    /* Address the email is sent from. With Brevo, this must be a verified
       sender in the Brevo account. */
    'sender' => '',

    /* Brevo > SMTP & API > API keys. Leave empty to use the server's own
       mail(), which is more likely to land in spam. */
    'brevo_api_key' => '',
];
