<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$configPath = __DIR__ . '/config.php';
if (!file_exists($configPath)) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'message' => 'Server database configuration missing.']);
    exit;
}

$config = require $configPath;

try {
    $dsn = sprintf(
        'mysql:host=%s;dbname=%s;charset=utf8mb4',
        $config['db_host'],
        $config['db_name']
    );
    $pdo = new PDO($dsn, $config['db_user'], $config['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'message' => 'Database connection error.']);
    exit;
}

function respond(array $data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function getJsonBody(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function formatLeadRow(array $row): array {
    return [
        'id' => $row['id'],
        'studentName' => $row['student_name'],
        'guardianName' => $row['guardian_name'] ?? '',
        'email' => $row['email'] ?? '',
        'phone' => $row['phone'] ?? '',
        'gradeApplying' => $row['grade_applying'] ?? '',
        'status' => $row['status'],
        'source' => $row['source'],
        'createdAt' => $row['created_at'],
        'lastContacted' => $row['last_contacted'] ?? 'Today',
        'notes' => $row['notes'] ?? '',
        'priority' => $row['priority'] ?? 'HIGH',
        'paymentStatus' => $row['payment_status'],
        'paidDate' => $row['paid_date'] ?: null,
        'assignedCourseId' => $row['assigned_course_id'] ?: ''
    ];
}

function fetchAllState(PDO $pdo): array {
    $leadsStmt = $pdo->query('SELECT * FROM leads ORDER BY created_at DESC, id DESC');
    $leads = array_map('formatLeadRow', $leadsStmt->fetchAll());

    $coursesStmt = $pdo->query('SELECT * FROM courses ORDER BY created_order DESC, title ASC');
    $coursesRaw = $coursesStmt->fetchAll();

    $matStmt = $pdo->query('SELECT * FROM course_materials ORDER BY sort_order ASC, id ASC');
    $materialsRaw = $matStmt->fetchAll();

    $materialsByCourse = [];
    $documents = [];

    foreach ($materialsRaw as $m) {
        $matObj = [
            'id' => $m['id'],
            'title' => $m['title'],
            'fileName' => $m['file_name'],
            'fileSize' => $m['file_size'],
            'totalPages' => (int) $m['total_pages'],
            'uploadedAt' => $m['uploaded_at'],
            'encryptionAlgorithm' => $m['encryption_algorithm'],
            'encryptionChecksum' => $m['encryption_checksum'],
            'documentRefId' => $m['document_ref_id'],
            'pdfUrl' => $m['pdf_url'],
            'downloadUrl' => $m['pdf_url']
        ];
        $materialsByCourse[$m['course_id']][] = $matObj;

        $documents[] = [
            'id' => $m['document_ref_id'] ?: $m['id'],
            'title' => $m['title'],
            'subject' => $m['title'],
            'grade' => 'Course Material',
            'uploadedBy' => 'Sriyam School',
            'uploadedAt' => $m['uploaded_at'],
            'type' => 'CURRICULUM_NOTES',
            'classification' => 'CONFIDENTIAL',
            'totalPages' => (int) $m['total_pages'],
            'viewsCount' => 0,
            'fileSize' => $m['file_size'],
            'fileName' => $m['file_name'],
            'pdfUrl' => $m['pdf_url']
        ];
    }

    $courses = [];
    foreach ($coursesRaw as $c) {
        $courseMats = $materialsByCourse[$c['id']] ?? [];
        $courses[] = [
            'id' => $c['id'],
            'title' => $c['title'],
            'code' => $c['code'],
            'department' => $c['department'],
            'semester' => $c['semester'],
            'instructor' => $c['instructor'],
            'enrolledCount' => (int) $c['enrolled_count'],
            'modulesCount' => count($courseMats),
            'status' => $c['status'],
            'description' => $c['description'] ?? '',
            'materials' => $courseMats
        ];
    }

    $signupStmt = $pdo->query('SELECT id, name, email, phone, auth_provider, status, assigned_role, requested_at FROM signup_requests ORDER BY id DESC');
    $signupRequests = array_map(static function ($r) {
        return [
            'id' => $r['id'],
            'name' => $r['name'],
            'email' => $r['email'],
            'phone' => $r['phone'],
            'authProvider' => $r['auth_provider'],
            'status' => $r['status'],
            'assignedRole' => $r['assigned_role'],
            'requestedAt' => $r['requested_at']
        ];
    }, $signupStmt->fetchAll());

    $usersStmt = $pdo->query('SELECT id, name, email, phone, auth_provider, role, created_at FROM registered_users ORDER BY id DESC');
    $registeredUsers = array_map(static function ($u) {
        return [
            'id' => $u['id'],
            'name' => $u['name'],
            'email' => $u['email'],
            'phone' => $u['phone'],
            'authProvider' => $u['auth_provider'],
            'role' => $u['role'],
            'createdAt' => $u['created_at']
        ];
    }, $usersStmt->fetchAll());

    return [
        'leads' => $leads,
        'courses' => $courses,
        'documents' => $documents,
        'signupRequests' => $signupRequests,
        'registeredUsers' => $registeredUsers
    ];
}

function logAudit(PDO $pdo, array $event): void {
    $stmt = $pdo->prepare('INSERT INTO audit_logs (id, timestamp, actor_name, actor_role, action, document_title, ip_address, status, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $stmt->execute([
        'log-' . round(microtime(true) * 1000) . '-' . bin2hex(random_bytes(2)),
        $event['timestamp'] ?? date('Y-m-d H:i:s'),
        $event['actorName'] ?? 'System',
        $event['actorRole'] ?? 'ADMIN',
        $event['action'] ?? 'DOCUMENT_VIEWED',
        $event['documentTitle'] ?? null,
        $_SERVER['REMOTE_ADDR'] ?? ($event['ipAddress'] ?? '127.0.0.1'),
        $event['status'] ?? 'LOGGED',
        $event['details'] ?? ''
    ]);
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

if ($action === 'health') {
    respond(['ok' => true, 'db' => true, 'time' => date('c')]);
}

if ($action === 'bootstrap' && $method === 'GET') {
    respond(['ok' => true, 'data' => fetchAllState($pdo)]);
}

if ($action === 'login' && $method === 'POST') {
    $body = getJsonBody();
    $username = strtolower(trim((string) ($body['username'] ?? '')));
    $password = trim((string) ($body['password'] ?? ''));

    // Built-in institutional accounts
    if ($username === 'admin' && $password === 'admin123') {
        $user = ['id' => 'user-admin', 'name' => 'Sriyam Administrator', 'email' => 'admin@sriyamschool.com', 'role' => 'ADMIN'];
        logAudit($pdo, ['actorName' => $user['name'], 'actorRole' => 'ADMIN', 'action' => 'STUDENT_LOGIN', 'details' => 'Admin logged in']);
        respond(['ok' => true, 'user' => $user]);
    }

    if (($username === 'teacher' || $username === 'faculty') && ($password === 'teacher123' || $password === 'admin123')) {
        $user = ['id' => 'user-teacher', 'name' => 'Sriyam Faculty', 'email' => 'faculty@sriyamschool.com', 'role' => 'TEACHER'];
        logAudit($pdo, ['actorName' => $user['name'], 'actorRole' => 'TEACHER', 'action' => 'STUDENT_LOGIN', 'details' => 'Faculty logged in']);
        respond(['ok' => true, 'user' => $user]);
    }

    // Registered approved users
    $uStmt = $pdo->prepare('SELECT * FROM registered_users WHERE LOWER(TRIM(email)) = ? OR LOWER(TRIM(name)) = ? LIMIT 1');
    $uStmt->execute([$username, $username]);
    $reg = $uStmt->fetch();

    if ($reg) {
        $valid = ($reg['auth_provider'] === 'GOOGLE')
            ? true
            : (!empty($reg['password_hash']) && password_verify($password, $reg['password_hash']));

        if ($valid) {
            $user = [
                'id' => $reg['id'],
                'name' => $reg['name'],
                'email' => $reg['email'],
                'role' => $reg['role']
            ];
            if ($reg['role'] === 'STUDENT') {
                $user['studentDetails'] = [
                    'rollNo' => strtoupper(substr($reg['id'], 0, 12)),
                    'grade' => 'Registered Student',
                    'ipAddress' => $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1'
                ];
            }
            logAudit($pdo, ['actorName' => $user['name'], 'actorRole' => $user['role'], 'action' => 'STUDENT_LOGIN', 'details' => 'Approved user logged in']);
            respond(['ok' => true, 'user' => $user]);
        }
    }

    // Admitted leads login
    $lStmt = $pdo->prepare('SELECT * FROM leads WHERE LOWER(TRIM(email)) = ? OR LOWER(TRIM(student_name)) = ? LIMIT 1');
    $lStmt->execute([$username, $username]);
    $lead = $lStmt->fetch();

    if ($lead && ($password === 'student123' || $password === 'admin123')) {
        $user = [
            'id' => 'lead-user-' . $lead['id'],
            'name' => $lead['student_name'],
            'email' => $lead['email'] ?: strtolower(str_replace(' ', '.', $lead['student_name'])) . '@student.sriyam',
            'role' => 'STUDENT',
            'studentDetails' => [
                'rollNo' => strtoupper($lead['id']),
                'grade' => $lead['grade_applying'],
                'ipAddress' => $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1'
            ]
        ];
        logAudit($pdo, ['actorName' => $user['name'], 'actorRole' => 'STUDENT', 'action' => 'STUDENT_LOGIN', 'details' => 'Student logged in via admission record']);
        respond(['ok' => true, 'user' => $user]);
    }

    if ($username === 'student' && ($password === 'student123' || $password === 'admin123')) {
        $user = [
            'id' => 'user-student',
            'name' => 'Student Account',
            'email' => 'student@sriyamschool.com',
            'role' => 'STUDENT',
            'studentDetails' => [
                'rollNo' => 'SRI-STUDENT',
                'grade' => 'Traditional Fashion Illustration',
                'ipAddress' => $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1'
            ]
        ];
        logAudit($pdo, ['actorName' => $user['name'], 'actorRole' => 'STUDENT', 'action' => 'STUDENT_LOGIN', 'details' => 'Student account logged in']);
        respond(['ok' => true, 'user' => $user]);
    }

    // Check pending / rejected signup requests
    $sStmt = $pdo->prepare('SELECT status FROM signup_requests WHERE LOWER(TRIM(email)) = ? OR LOWER(TRIM(name)) = ? ORDER BY id DESC LIMIT 1');
    $sStmt->execute([$username, $username]);
    $req = $sStmt->fetch();
    if ($req) {
        if ($req['status'] === 'PENDING') {
            respond(['ok' => false, 'message' => 'Your account sign-up is pending Administrator approval. Please wait for Admin confirmation.'], 403);
        }
        if ($req['status'] === 'REJECTED') {
            respond(['ok' => false, 'message' => 'Your sign-up request was declined by the Administrator.'], 403);
        }
    }

    respond(['ok' => false, 'message' => 'Invalid username or password. Please verify your credentials or sign up.'], 401);
}

if ($action === 'google_signin' && $method === 'POST') {
    $body = getJsonBody();
    $email = strtolower(trim((string) ($body['email'] ?? '')));

    $uStmt = $pdo->prepare('SELECT * FROM registered_users WHERE LOWER(TRIM(email)) = ? LIMIT 1');
    $uStmt->execute([$email]);
    $reg = $uStmt->fetch();

    if ($reg) {
        $user = [
            'id' => $reg['id'],
            'name' => $reg['name'],
            'email' => $reg['email'],
            'role' => $reg['role']
        ];
        if ($reg['role'] === 'STUDENT') {
            $user['studentDetails'] = [
                'rollNo' => strtoupper(substr($reg['id'], 0, 12)),
                'grade' => 'Google Registered Student',
                'ipAddress' => $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1'
            ];
        }
        respond(['ok' => true, 'user' => $user]);
    }

    $sStmt = $pdo->prepare('SELECT status FROM signup_requests WHERE LOWER(TRIM(email)) = ? ORDER BY id DESC LIMIT 1');
    $sStmt->execute([$email]);
    $req = $sStmt->fetch();
    if ($req && $req['status'] === 'PENDING') {
        respond(['ok' => false, 'message' => 'Your Google sign-up request is still pending Administrator approval.'], 403);
    }
    if ($req && $req['status'] === 'REJECTED') {
        respond(['ok' => false, 'message' => 'Your Google sign-up request was declined by the Administrator.'], 403);
    }

    respond(['ok' => false, 'message' => 'No approved Google account found with that email. Please sign up first.'], 404);
}

if ($action === 'signup' && $method === 'POST') {
    $body = getJsonBody();
    $name = trim((string) ($body['name'] ?? ''));
    $email = trim((string) ($body['email'] ?? ''));
    $phone = trim((string) ($body['phone'] ?? ''));
    $password = trim((string) ($body['password'] ?? ''));
    $authProvider = ($body['authProvider'] ?? 'MANUAL') === 'GOOGLE' ? 'GOOGLE' : 'MANUAL';

    if ($name === '' || $email === '') {
        respond(['ok' => false, 'message' => 'Name and email are required.'], 400);
    }

    $normEmail = strtolower($email);

    $chkUser = $pdo->prepare('SELECT id FROM registered_users WHERE LOWER(TRIM(email)) = ? LIMIT 1');
    $chkUser->execute([$normEmail]);
    if ($chkUser->fetch()) {
        respond(['ok' => false, 'message' => 'An approved account with this email already exists. Please Sign In instead.'], 409);
    }

    $chkPending = $pdo->prepare('SELECT id FROM signup_requests WHERE LOWER(TRIM(email)) = ? AND status = "PENDING" LIMIT 1');
    $chkPending->execute([$normEmail]);
    if ($chkPending->fetch()) {
        respond(['ok' => false, 'message' => 'A sign-up request for this email is already pending Administrator approval.'], 409);
    }

    $id = 'req-' . round(microtime(true) * 1000) . '-' . bin2hex(random_bytes(2));
    $passHash = ($authProvider === 'MANUAL' && $password !== '') ? password_hash($password, PASSWORD_DEFAULT) : null;
    $requestedAt = date('d M Y, h:i A');

    $ins = $pdo->prepare('INSERT INTO signup_requests (id, name, email, phone, password_hash, auth_provider, status, requested_at) VALUES (?, ?, ?, ?, ?, ?, "PENDING", ?)');
    $ins->execute([$id, $name, $email, $phone ?: 'Not provided', $passHash, $authProvider, $requestedAt]);

    respond([
        'ok' => true,
        'message' => 'Account request submitted! An Administrator will approve your account and assign your role (Student or Faculty) before you can sign in.',
        'request' => [
            'id' => $id,
            'name' => $name,
            'email' => $email,
            'phone' => $phone ?: 'Not provided',
            'authProvider' => $authProvider,
            'status' => 'PENDING',
            'requestedAt' => $requestedAt
        ]
    ]);
}

if ($action === 'signup_approve' && $method === 'POST') {
    $body = getJsonBody();
    $reqId = trim((string) ($body['id'] ?? ''));
    $role = ($body['role'] ?? 'STUDENT') === 'TEACHER' ? 'TEACHER' : 'STUDENT';
    $addStudentToAdmissions = (bool) ($body['addStudentToAdmissions'] ?? true);

    $stmt = $pdo->prepare('SELECT * FROM signup_requests WHERE id = ? LIMIT 1');
    $stmt->execute([$reqId]);
    $req = $stmt->fetch();
    if (!$req) {
        respond(['ok' => false, 'message' => 'Sign-up request not found.'], 404);
    }

    $pdo->beginTransaction();
    try {
        $upd = $pdo->prepare('UPDATE signup_requests SET status = "APPROVED", assigned_role = ? WHERE id = ?');
        $upd->execute([$role, $reqId]);

        $userId = 'usr-' . round(microtime(true) * 1000);
        $createdAt = date('Y-m-d');

        $insUser = $pdo->prepare('INSERT IGNORE INTO registered_users (id, name, email, phone, password_hash, auth_provider, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $insUser->execute([
            $userId,
            $req['name'],
            $req['email'],
            $req['phone'],
            $req['password_hash'],
            $req['auth_provider'],
            $role,
            $createdAt
        ]);

        if ($role === 'STUDENT' && $addStudentToAdmissions) {
            $chkLead = $pdo->prepare('SELECT id FROM leads WHERE LOWER(TRIM(email)) = ? LIMIT 1');
            $chkLead->execute([strtolower(trim($req['email']))]);
            if (!$chkLead->fetch()) {
                $firstCourse = $pdo->query('SELECT id, semester FROM courses ORDER BY created_order DESC LIMIT 1')->fetch();
                $leadId = 'lead-' . round(microtime(true) * 1000);
                $insLead = $pdo->prepare('INSERT INTO leads (id, student_name, guardian_name, email, phone, grade_applying, status, source, created_at, last_contacted, notes, priority, payment_status, paid_date, assigned_course_id) VALUES (?, ?, "", ?, ?, ?, "ENROLLED", "WEBSITE", ?, "Today", ?, "HIGH", "UNPAID", NULL, ?)');
                $insLead->execute([
                    $leadId,
                    $req['name'],
                    $req['email'],
                    $req['phone'] ?: 'Not provided',
                    $firstCourse['semester'] ?? 'Foundation to Intermediate',
                    $createdAt,
                    'Approved from ' . ($req['auth_provider'] === 'GOOGLE' ? 'Google' : 'Manual') . ' Sign-Up. Mark PAID to start 1-month timer.',
                    $firstCourse['id'] ?? ''
                ]);
            }
        }

        $pdo->commit();
        logAudit($pdo, [
            'actorName' => 'Administrator',
            'actorRole' => 'ADMIN',
            'action' => 'STUDENT_LOGIN',
            'details' => "Approved {$req['name']} ({$req['email']}) as {$role}"
        ]);
        respond(['ok' => true, 'data' => fetchAllState($pdo)]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        respond(['ok' => false, 'message' => 'Failed to approve sign-up request.'], 500);
    }
}

if ($action === 'signup_reject' && $method === 'POST') {
    $body = getJsonBody();
    $reqId = trim((string) ($body['id'] ?? ''));
    $upd = $pdo->prepare('UPDATE signup_requests SET status = "REJECTED" WHERE id = ?');
    $upd->execute([$reqId]);
    respond(['ok' => true, 'data' => fetchAllState($pdo)]);
}

if ($action === 'lead_add' && $method === 'POST') {
    $body = getJsonBody();
    $id = 'lead-' . round(microtime(true) * 1000) . '-' . bin2hex(random_bytes(2));
    $createdAt = date('Y-m-d');
    $payStatus = ($body['paymentStatus'] ?? 'UNPAID') === 'PAID' ? 'PAID' : 'UNPAID';
    $paidDate = $payStatus === 'PAID' ? ($body['paidDate'] ?: $createdAt) : null;

    $stmt = $pdo->prepare('INSERT INTO leads (id, student_name, guardian_name, email, phone, grade_applying, status, source, created_at, last_contacted, notes, priority, payment_status, paid_date, assigned_course_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $stmt->execute([
        $id,
        trim((string) ($body['studentName'] ?? '')),
        trim((string) ($body['guardianName'] ?? '')),
        trim((string) ($body['email'] ?? '')),
        trim((string) ($body['phone'] ?? '')),
        trim((string) ($body['gradeApplying'] ?? '')),
        $body['status'] ?? 'ENROLLED',
        $body['source'] ?? 'WEBSITE',
        $createdAt,
        $body['lastContacted'] ?? 'Today',
        $body['notes'] ?? '',
        $body['priority'] ?? 'HIGH',
        $payStatus,
        $paidDate,
        $body['assignedCourseId'] ?? ''
    ]);

    respond(['ok' => true, 'data' => fetchAllState($pdo)]);
}

if ($action === 'leads_bulk' && $method === 'POST') {
    $body = getJsonBody();
    $items = $body['leads'] ?? [];
    if (!is_array($items) || count($items) === 0) {
        respond(['ok' => false, 'message' => 'No leads provided.'], 400);
    }

    $createdAt = date('Y-m-d');
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('INSERT INTO leads (id, student_name, guardian_name, email, phone, grade_applying, status, source, created_at, last_contacted, notes, priority, payment_status, paid_date, assigned_course_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach ($items as $idx => $item) {
            $id = 'lead-' . round(microtime(true) * 1000) . '-' . $idx . '-' . bin2hex(random_bytes(2));
            $payStatus = ($item['paymentStatus'] ?? 'UNPAID') === 'PAID' ? 'PAID' : 'UNPAID';
            $paidDate = $payStatus === 'PAID' ? ($item['paidDate'] ?: $createdAt) : null;
            $stmt->execute([
                $id,
                trim((string) ($item['studentName'] ?? '')),
                trim((string) ($item['guardianName'] ?? '')),
                trim((string) ($item['email'] ?? '')),
                trim((string) ($item['phone'] ?? 'Not provided')),
                trim((string) ($item['gradeApplying'] ?? '')),
                $item['status'] ?? 'ENROLLED',
                $item['source'] ?? 'WEBSITE',
                $createdAt,
                $item['lastContacted'] ?? 'Today',
                $item['notes'] ?? '',
                $item['priority'] ?? 'HIGH',
                $payStatus,
                $paidDate,
                $item['assignedCourseId'] ?? ''
            ]);
        }
        $pdo->commit();
        respond(['ok' => true, 'data' => fetchAllState($pdo)]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        respond(['ok' => false, 'message' => 'Bulk Excel import failed.'], 500);
    }
}

if ($action === 'lead_status' && $method === 'POST') {
    $body = getJsonBody();
    $stmt = $pdo->prepare('UPDATE leads SET status = ?, last_contacted = "Today" WHERE id = ?');
    $stmt->execute([$body['status'] ?? 'ENROLLED', $body['id'] ?? '']);
    respond(['ok' => true, 'data' => fetchAllState($pdo)]);
}

if ($action === 'lead_payment' && $method === 'POST') {
    $body = getJsonBody();
    $payStatus = ($body['paymentStatus'] ?? 'UNPAID') === 'PAID' ? 'PAID' : 'UNPAID';
    $paidDate = $payStatus === 'PAID' ? ($body['paidDate'] ?: date('Y-m-d')) : null;
    $leadId = $body['id'] ?? '';

    if (!empty($body['assignedCourseId'])) {
        $stmt = $pdo->prepare('UPDATE leads SET payment_status = ?, paid_date = ?, assigned_course_id = ? WHERE id = ?');
        $stmt->execute([$payStatus, $paidDate, $body['assignedCourseId'], $leadId]);
    } else {
        $stmt = $pdo->prepare('UPDATE leads SET payment_status = ?, paid_date = ? WHERE id = ?');
        $stmt->execute([$payStatus, $paidDate, $leadId]);
    }

    respond(['ok' => true, 'data' => fetchAllState($pdo)]);
}

if ($action === 'course_create' && $method === 'POST') {
    if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        respond(['ok' => false, 'message' => 'A valid PDF file upload is required.'], 400);
    }

    $uploadsDir = dirname(__DIR__) . '/uploads';
    if (!is_dir($uploadsDir)) {
        mkdir($uploadsDir, 0755, true);
    }

    $origName = basename((string) $_FILES['file']['name']);
    $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', $origName);
    $storedName = round(microtime(true) * 1000) . '_' . $safeName;
    $destPath = $uploadsDir . '/' . $storedName;

    if (!move_uploaded_file($_FILES['file']['tmp_name'], $destPath)) {
        respond(['ok' => false, 'message' => 'Failed to save uploaded PDF file on server.'], 500);
    }

    $pdfUrl = '/uploads/' . $storedName;
    $sizeMb = number_format(((int) $_FILES['file']['size']) / (1024 * 1024), 1) . ' MB';

    $courseId = 'crs-' . round(microtime(true) * 1000);
    $materialId = 'mat-' . round(microtime(true) * 1000);
    $docId = 'doc-' . round(microtime(true) * 1000);

    $title = trim((string) ($_POST['title'] ?? 'Untitled Course'));
    $code = trim((string) ($_POST['code'] ?? 'CRS-NEW'));
    $department = trim((string) ($_POST['department'] ?? 'Fashion Illustration'));
    $semester = trim((string) ($_POST['semester'] ?? 'Foundation to Intermediate'));
    $instructor = trim((string) ($_POST['instructor'] ?? 'Sriyam School'));
    $description = trim((string) ($_POST['description'] ?? 'Protected course material safe.'));
    $pdfTitle = trim((string) ($_POST['pdfTitle'] ?? $origName));
    $totalPages = max(1, (int) ($_POST['totalPages'] ?? 1));
    $uploadedAt = date('d M Y');
    $checksum = 'sha256-' . hash_file('sha256', $destPath);

    $pdo->beginTransaction();
    try {
        $cStmt = $pdo->prepare('INSERT INTO courses (id, title, code, department, semester, instructor, enrolled_count, modules_count, status, description, created_order) VALUES (?, ?, ?, ?, ?, ?, 0, 1, "ACTIVE", ?, ?)');
        $cStmt->execute([$courseId, $title, $code, $department, $semester, $instructor, $description, round(microtime(true) * 1000)]);

        $mStmt = $pdo->prepare('INSERT INTO course_materials (id, course_id, title, file_name, file_size, total_pages, uploaded_at, encryption_algorithm, encryption_checksum, document_ref_id, pdf_url, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, "AES-256-GCM", ?, ?, ?, 1)');
        $mStmt->execute([$materialId, $courseId, $pdfTitle, $origName, $sizeMb, $totalPages, $uploadedAt, $checksum, $docId, $pdfUrl]);

        $pdo->commit();
        respond(['ok' => true, 'courseId' => $courseId, 'data' => fetchAllState($pdo)]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        @unlink($destPath);
        respond(['ok' => false, 'message' => 'Failed to save course to database.'], 500);
    }
}

if ($action === 'material_add' && $method === 'POST') {
    if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        respond(['ok' => false, 'message' => 'A valid PDF file upload is required.'], 400);
    }

    $courseId = trim((string) ($_POST['courseId'] ?? ''));
    if ($courseId === '') {
        respond(['ok' => false, 'message' => 'Course ID is required.'], 400);
    }

    $uploadsDir = dirname(__DIR__) . '/uploads';
    if (!is_dir($uploadsDir)) {
        mkdir($uploadsDir, 0755, true);
    }

    $origName = basename((string) $_FILES['file']['name']);
    $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', $origName);
    $storedName = round(microtime(true) * 1000) . '_' . $safeName;
    $destPath = $uploadsDir . '/' . $storedName;

    if (!move_uploaded_file($_FILES['file']['tmp_name'], $destPath)) {
        respond(['ok' => false, 'message' => 'Failed to save uploaded PDF file on server.'], 500);
    }

    $pdfUrl = '/uploads/' . $storedName;
    $sizeMb = number_format(((int) $_FILES['file']['size']) / (1024 * 1024), 1) . ' MB';

    $materialId = 'mat-' . round(microtime(true) * 1000);
    $docId = 'doc-' . round(microtime(true) * 1000);
    $title = trim((string) ($_POST['title'] ?? $origName));
    $totalPages = max(1, (int) ($_POST['totalPages'] ?? 1));
    $uploadedAt = date('d M Y');
    $checksum = 'sha256-' . hash_file('sha256', $destPath);

    $mStmt = $pdo->prepare('INSERT INTO course_materials (id, course_id, title, file_name, file_size, total_pages, uploaded_at, encryption_algorithm, encryption_checksum, document_ref_id, pdf_url, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, "AES-256-GCM", ?, ?, ?, ?)');
    $mStmt->execute([$materialId, $courseId, $title, $origName, $sizeMb, $totalPages, $uploadedAt, $checksum, $docId, $pdfUrl, time()]);

    respond(['ok' => true, 'data' => fetchAllState($pdo)]);
}

if ($action === 'course_delete' && $method === 'POST') {
    $body = getJsonBody();
    $courseId = trim((string) ($body['id'] ?? ''));

    $matStmt = $pdo->prepare('SELECT pdf_url FROM course_materials WHERE course_id = ?');
    $matStmt->execute([$courseId]);
    $mats = $matStmt->fetchAll();

    foreach ($mats as $m) {
        if (!empty($m['pdf_url']) && strpos($m['pdf_url'], '/uploads/') === 0) {
            $filePath = dirname(__DIR__) . $m['pdf_url'];
            if (is_file($filePath)) {
                @unlink($filePath);
            }
        }
    }

    $del = $pdo->prepare('DELETE FROM courses WHERE id = ?');
    $del->execute([$courseId]);

    respond(['ok' => true, 'data' => fetchAllState($pdo)]);
}

if ($action === 'audit' && $method === 'POST') {
    $body = getJsonBody();
    logAudit($pdo, $body);
    respond(['ok' => true]);
}

respond(['ok' => false, 'message' => 'Unknown API action.'], 404);
