<?php
declare(strict_types=1);

/**
 * Careers application form: validates the submission and emails it to the
 * salon. Nothing is written to the database.
 *
 * Addresses come from api/config/mail.php (gitignored, see
 * mail.example.php). Sends through Brevo when that file has an API key,
 * otherwise through the server's own mail().
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/helpers.php';

const CAREERS_FAILURE_MESSAGE = 'We could not send your application. Please WhatsApp or call us on +91 9142351661.';

/** Returns false once $key has been used $limit times in the last hour. */
function careers_within_limit(string $key, int $limit): bool
{
    $path = sys_get_temp_dir() . '/aarvella_careers_' . hash('sha256', __DIR__ . $key);
    $file = fopen($path, 'c+');

    if ($file === false) {
        return true;
    }

    flock($file, LOCK_EX);
    $recent = array_filter(
        explode("\n", (string) stream_get_contents($file)),
        static fn (string $time): bool => (int) $time > time() - 3600
    );
    $allowed = count($recent) < $limit;

    if ($allowed) {
        $recent[] = (string) time();
        ftruncate($file, 0);
        rewind($file);
        fwrite($file, implode("\n", $recent));
    }

    fclose($file);

    return $allowed;
}

function careers_send(string $subject, string $body): bool
{
    $configFile = __DIR__ . '/../config/mail.php';
    $config = is_file($configFile) ? require $configFile : [];
    $recipient = $config['careers_recipient'] ?? '';
    $sender = $config['sender'] ?? '';
    $apiKey = $config['brevo_api_key'] ?? '';

    if (!valid_email($recipient) || !valid_email($sender)) {
        error_log('[careers/apply] api/config/mail.php is missing or has no valid addresses.');
        return false;
    }

    if ($apiKey === '') {
        return mail(
            $recipient,
            mb_encode_mimeheader($subject, 'UTF-8', 'B', "\r\n"),
            chunk_split(base64_encode($body)),
            [
                'From' => 'Aarvella Website <' . $sender . '>',
                'MIME-Version' => '1.0',
                'Content-Type' => 'text/plain; charset=UTF-8',
                'Content-Transfer-Encoding' => 'base64',
            ]
        );
    }

    $request = curl_init('https://api.brevo.com/v3/smtp/email');
    curl_setopt_array($request, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => [
            'api-key: ' . $apiKey,
            'Content-Type: application/json',
            'Accept: application/json',
        ],
        CURLOPT_POSTFIELDS => json_encode([
            'sender' => ['name' => 'Aarvella Website', 'email' => $sender],
            'to' => [['email' => $recipient]],
            'subject' => $subject,
            'textContent' => $body,
        ], JSON_THROW_ON_ERROR),
    ]);
    curl_exec($request);
    $status = (int) curl_getinfo($request, CURLINFO_RESPONSE_CODE);

    if ($status !== 201) {
        error_log('[careers/apply] Brevo returned HTTP ' . $status . ' ' . curl_error($request));
        return false;
    }

    return true;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond_json(false, 'Invalid request method.', [], 405);
}

/* Requiring JSON means another site cannot submit this form on a visitor's
   behalf: browsers must first ask permission, which cors.php refuses. */
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
    respond_json(false, 'Please enable JavaScript to send this form, or WhatsApp us on +91 9142351661.', [], 415);
}

$input = get_json_input();

$field = static function (string $name, int $maxLength, bool $multiline = false) use ($input): string {
    $value = is_string($input[$name] ?? null) ? mb_scrub($input[$name], 'UTF-8') : '';
    /* Control characters are dropped so a value cannot forge extra lines. */
    $value = $multiline
        ? preg_replace('/[^\P{Cc}\n\t]/u', '', $value)
        : preg_replace('/\p{Cc}+/u', ' ', $value);

    return mb_substr(clean_string($value), 0, $maxLength);
};

/* Hidden field that people never see; only bots fill it in. */
if ($field('website', 200) !== '') {
    respond_json(true, 'Thank you. Your application has been sent.');
}

$fullName = $field('full_name', 100);
$phone = $field('phone', 20);
$role = $field('role', 100);
$experience = $field('experience', 100);
$notes = $field('notes', 3000, true);

if ($fullName === '' || $role === '') {
    respond_json(false, 'Please enter your name and the role you are applying for.', [], 422);
}

if (!valid_phone($phone)) {
    respond_json(false, 'Please enter a valid phone number.', [], 422);
}

if (!careers_within_limit(get_client_ip(), 5) || !careers_within_limit('all', 60)) {
    respond_json(false, 'Too many applications sent. Please try again later or WhatsApp us on +91 9142351661.', [], 429);
}

$body = implode("\n", [
    'New application from the Careers page on aarvella.com',
    '',
    'Name: ' . $fullName,
    'Phone: ' . $phone,
    'Role: ' . $role,
    'Experience: ' . ($experience ?: 'Not provided'),
    '',
    'Portfolio / Notes:',
    $notes ?: 'Not provided',
    '',
    'Received: ' . (new DateTimeImmutable('now', new DateTimeZone('Asia/Kolkata')))->format('j F Y, g:i A') . ' IST',
]);

try {
    $sent = careers_send('Job application: ' . $role . ' - ' . $fullName, $body);
} catch (Throwable $e) {
    error_log('[careers/apply] ' . get_class($e) . ': ' . $e->getMessage());
    $sent = false;
}

if (!$sent) {
    error_log('[careers/apply] Application email was not sent.');
    respond_json(false, CAREERS_FAILURE_MESSAGE, [], 500);
}

respond_json(true, 'Thank you. Your application has been sent. Our team will contact you by phone.');
