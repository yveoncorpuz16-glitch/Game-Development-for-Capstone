/*
 * LEARNING CONTENT - edit this file to add or change questions.
 * Every task id in shared/taskdefs.js has a pool of mini-games. One is picked at random each time.
 *
 * Mini-game types:
 *   choice   { q, options[], answer, why }
 *   multi    { q, options[], answers[], why }
 *   order    { q, steps[] (in the CORRECT order), why }
 *   classify { q, buckets[2], items:[{ t, b (0|1), why }] }
 *   match    { q, pairs:[[left,right],...], why }
 */
window.CONTENT = {
  pools: {
    phish: [
      { type: 'classify', q: 'Phishing or safe? Judge each email.', buckets: ['Safe', 'Phishing'], items: [
        { t: 'From it-support@school-helpdesk-login.com: "Your mailbox is full. Verify your password within 24 hours or lose access!"', b: 1, why: 'Urgency, a look-alike sender domain, and a request for your password are classic phishing signs.' },
        { t: 'From your instructor\'s school email: "Lab 4 moves to Room 205 tomorrow." No links or attachments.', b: 0, why: 'Known sender, normal information, nothing to click or open.' },
        { t: '"You won a free laptop! Click bit.ly/claim-now and enter your card number."', b: 1, why: 'Too-good-to-be-true prizes plus shortened links and card details = scam.' },
        { t: 'Attachment "Invoice_2026.pdf.exe" from an unknown sender.', b: 1, why: 'A double extension hides an executable program. Never open it.' },
      ] },
      { type: 'classify', q: 'Phishing or safe? Judge each message.', buckets: ['Safe', 'Phishing'], items: [
        { t: 'Automatic calendar reminder for a meeting you scheduled yourself.', b: 0, why: 'You created the event, so the reminder is expected.' },
        { t: '"Your account will be deleted in 1 hour. Sign in at paypa1-secure.com"', b: 1, why: 'Fake urgency and a typo-squatted domain (a number 1 instead of the letter l).' },
        { t: 'A classmate sends the group-project file you asked for through the school\'s normal file-sharing system.', b: 0, why: 'You expected it, and it came through a trusted channel.' },
        { t: '"Dear Customer, we detected a virus. Call this number and allow remote access."', b: 1, why: 'Scammers pose as tech support to get remote access to your computer.' },
      ] },
      { type: 'choice', q: 'Which message is MOST likely a phishing attempt?', options: [
        'A reminder from the registrar with no links, sent to your school email',
        '"URGENT: confirm your bank PIN now or your account will be closed" from an unknown address',
        'A newsletter you subscribed to, with an unsubscribe link at the bottom',
        'A reply from a teacher to a question you asked yesterday',
      ], answer: 1, why: 'Real banks never ask for your PIN by email, and the urgent threat is meant to make you panic.' },
      { type: 'multi', q: 'Select ALL the red flags of a phishing email.', options: [
        'Creates urgent pressure ("act within 24 hours")',
        'Sender domain is slightly misspelled',
        'Asks you to verify your password through a link',
        'Comes from a colleague you know, about a task you discussed',
      ], answers: [0, 1, 2], why: 'Urgency, look-alike domains, and credential requests are the big three. A known sender discussing a real task is normal.' },
    ],

    password: [
      { type: 'choice', q: 'Which password is the strongest?', options: ['Summer2024', 'P@ssw0rd!', 'Rainy-Lab-Turtle-Coffee-47', '12345678'], answer: 2, why: 'Length and unpredictability win. Common words with "clever" symbol swaps are easy for attackers to guess.' },
      { type: 'multi', q: 'Select ALL good password habits.', options: [
        'Use a unique password for every account',
        'Use a password manager',
        'Reuse one strong password everywhere',
        'Share your password with a trusted classmate',
        'Use a long passphrase',
      ], answers: [0, 1, 4], why: 'If one site leaks a reused password, attackers try it everywhere. Never share passwords, even with friends.' },
      { type: 'classify', q: 'Good habit or bad habit?', buckets: ['Good habit', 'Bad habit'], items: [
        { t: 'Writing your password on a sticky note on the monitor', b: 1, why: 'Anyone walking by can read it.' },
        { t: 'Turning on two-factor authentication', b: 0, why: 'A stolen password alone is no longer enough to get in.' },
        { t: 'Using your birthday as your PIN', b: 1, why: 'Birthdays are easy to find or guess.' },
        { t: 'Letting a password manager generate random passwords', b: 0, why: 'Random, unique passwords are far harder to crack.' },
      ] },
    ],

    updates: [
      { type: 'multi', q: 'Which updates should you install promptly?', options: [
        'Operating system security patch',
        'Browser security update',
        'A random "Flash Player update" pop-up on a website',
        'Antivirus definition update',
      ], answers: [0, 1, 3], why: 'Fake update pop-ups on websites are a common way to spread malware. Update from the official settings or vendor.' },
      { type: 'choice', q: 'Why are software updates important for security?', options: [
        'They make the screen brighter',
        'They fix known vulnerabilities that attackers can exploit',
        'They only free up disk space',
        'They are required by the keyboard',
      ], answer: 1, why: 'Attackers actively scan for systems missing patches for known flaws.' },
      { type: 'order', q: 'Put the steps for safely updating a lab PC in order.', steps: [
        'Save your work and close programs',
        'Back up important files',
        'Install the update from the official source',
        'Restart the computer',
        'Verify the update installed',
      ], why: 'Protect your data first, update from a trusted source, then confirm it worked.' },
      { type: 'choice', q: 'What is a "zero-day" vulnerability?', options: [
        'A flaw that attackers can exploit before a fix exists',
        'A bug that is fixed on the first day',
        'A virus that deletes files in 24 hours',
        'A free software trial',
      ], answer: 0, why: 'Developers have had "zero days" to fix it, so defenders rely on other protections until a patch arrives.' },
    ],

    twofa: [
      { type: 'order', q: 'Put the steps to enable 2FA in order.', steps: [
        'Sign in and open your account security settings',
        'Choose "Two-factor authentication"',
        'Select an authenticator app',
        'Scan the QR code with the app',
        'Enter the 6-digit code to confirm',
        'Save the backup recovery codes somewhere safe',
      ], why: 'Always store recovery codes safely, or you can lock yourself out.' },
      { type: 'choice', q: 'Which is the strongest second factor?', options: ['A second password', 'A hardware security key or authenticator app', 'A security question', 'Your username'], answer: 1, why: 'Keys and authenticator apps are hard to phish or guess. Security questions are often easy to look up.' },
      { type: 'classify', q: 'Which kind of authentication factor is it?', buckets: ['Something you know', 'Something you have'], items: [
        { t: 'Password', b: 0, why: 'Knowledge factor.' },
        { t: 'Phone running an authenticator app', b: 1, why: 'Possession factor.' },
        { t: 'PIN', b: 0, why: 'Knowledge factor.' },
        { t: 'USB security key', b: 1, why: 'Possession factor.' },
      ] },
    ],

    backup: [
      { type: 'choice', q: 'What does the 3-2-1 backup rule say?', options: [
        '3 copies of data, on 2 different media, with 1 copy offsite',
        '3 drives, 2 servers, 1 laptop',
        '3 backups per day, 2 per week, 1 per month',
        '3 passwords, 2 locations, 1 key',
      ], answer: 0, why: 'Multiple copies on different media, with one stored elsewhere, survive fire, theft, and ransomware.' },
      { type: 'classify', q: 'Good or bad backup practice?', buckets: ['Good', 'Bad'], items: [
        { t: 'Test restoring files from the backup regularly', b: 0, why: 'A backup you have never tested might not work.' },
        { t: 'Keep the only backup on the same PC', b: 1, why: 'If the PC fails or is infected, the backup goes with it.' },
        { t: 'Keep one copy offsite or in the cloud', b: 0, why: 'It survives local disasters.' },
        { t: 'Never check whether backups finished', b: 1, why: 'Silent failures are common.' },
      ] },
      { type: 'order', q: 'Put the backup steps in order.', steps: [
        'Choose what to back up',
        'Pick the destination (external drive or cloud)',
        'Run the backup',
        'Verify the backup completed',
        'Test restoring a file',
      ], why: 'Verifying and test-restoring are what turn a copy into a real backup.' },
      { type: 'choice', q: 'Ransomware encrypted the lab files. What recovers them fastest?', options: ['Paying the ransom', 'A recent offline backup', 'Restarting the PC', 'Deleting the files'], answer: 1, why: 'Paying does not guarantee your files back. A clean backup does.' },
    ],

    firewall: [
      { type: 'classify', q: 'Policy: ALLOW web browsing (ports 80 and 443). BLOCK risky remote access from outside.', buckets: ['ALLOW', 'BLOCK'], items: [
        { t: 'TCP 443 (HTTPS) from a lab PC to the internet', b: 0, why: 'Normal secure web browsing.' },
        { t: 'TCP 23 (Telnet) from the internet to the server', b: 1, why: 'Telnet is unencrypted and should never be exposed.' },
        { t: 'TCP 3389 (Remote Desktop) from an unknown outside address', b: 1, why: 'Exposed Remote Desktop is a favorite ransomware entry point.' },
        { t: 'TCP 80 (HTTP) from a lab PC to a website', b: 0, why: 'Normal web traffic allowed by the policy.' },
      ] },
      { type: 'classify', q: 'Policy: ALLOW DNS and HTTPS. BLOCK everything else from outside.', buckets: ['ALLOW', 'BLOCK'], items: [
        { t: 'UDP 53 DNS lookup from a lab PC', b: 0, why: 'DNS lets computers find websites by name.' },
        { t: 'TCP 22 (SSH) from an unknown address on the internet', b: 1, why: 'Unknown outside hosts should not reach remote login services.' },
        { t: 'TCP 443 to the school portal', b: 0, why: 'HTTPS is allowed.' },
        { t: 'Inbound connection to the database port 3306 from the internet', b: 1, why: 'Databases should not be reachable from the open internet.' },
      ] },
      { type: 'match', q: 'Match each port to its service.', pairs: [['443', 'HTTPS (secure web)'], ['22', 'SSH (secure remote login)'], ['53', 'DNS (name lookup)'], ['25', 'SMTP (sending email)']], why: 'Knowing common ports helps you write sensible firewall rules.' },
      { type: 'choice', q: 'What does a firewall do?', options: ['Filters network traffic based on rules', 'Speeds up your internet', 'Backs up your files', 'Cools the server room'], answer: 0, why: 'A firewall allows or blocks traffic according to rules you define.' },
    ],

    wifi: [
      { type: 'multi', q: 'Select ALL settings that harden a Wi-Fi network.', options: [
        'Use WPA3 (or WPA2 with AES)',
        'Keep the default router admin password',
        'Change the default router admin password',
        'Disable WPS',
        'Turn off encryption so it is faster',
      ], answers: [0, 2, 3], why: 'Default admin passwords are public knowledge, and WPS has known weaknesses.' },
      { type: 'choice', q: 'Which Wi-Fi security option is the weakest?', options: ['WPA3', 'WPA2 with AES', 'WEP', 'WPA3 with a long passphrase'], answer: 2, why: 'WEP is obsolete and can be cracked in minutes.' },
      { type: 'classify', q: 'Good or bad Wi-Fi practice?', buckets: ['Good', 'Bad'], items: [
        { t: 'Separate guest network for visitors', b: 0, why: 'Keeps visitors away from internal devices.' },
        { t: 'Router firmware never updated', b: 1, why: 'Old firmware keeps known vulnerabilities.' },
        { t: 'Open Wi-Fi with no password for staff systems', b: 1, why: 'Anyone nearby could join and sniff traffic.' },
        { t: 'Strong passphrase with WPA3', b: 0, why: 'Strong encryption and a strong secret.' },
      ] },
    ],

    files: [
      { type: 'classify', q: 'Document or program? Sort the files.', buckets: ['Document', 'Program'], items: [
        { t: 'thesis.pdf', b: 0, why: 'PDF is a document format.' },
        { t: 'setup.exe', b: 1, why: '.exe files run programs.' },
        { t: 'slides.pptx', b: 0, why: 'PowerPoint presentation document.' },
        { t: 'installer.msi', b: 1, why: 'A Windows installer package.' },
      ] },
      { type: 'match', q: 'Match each file extension to its type.', pairs: [['.xlsx', 'Spreadsheet'], ['.mp4', 'Video'], ['.zip', 'Compressed archive'], ['.py', 'Python source code']], why: 'Extensions tell you what a file is, and which ones can run code.' },
      { type: 'order', q: 'Order the storage units from SMALLEST to LARGEST.', steps: ['Byte', 'Kilobyte (KB)', 'Megabyte (MB)', 'Gigabyte (GB)', 'Terabyte (TB)'], why: 'Each step up is roughly 1,000 (or 1,024) times larger.' },
      { type: 'choice', q: 'Which extension is MOST dangerous to open from an unknown email?', options: ['.txt', '.jpg', '.exe', '.csv'], answer: 2, why: 'An .exe runs a program on your computer.' },
    ],

    hardware: [
      { type: 'match', q: 'Match each component to its job.', pairs: [['CPU', 'Processes instructions (the "brain")'], ['RAM', 'Short-term working memory'], ['SSD', 'Long-term file storage'], ['PSU', 'Supplies power to the parts']], why: 'Knowing what each part does helps you troubleshoot.' },
      { type: 'match', q: 'Match each component to its job.', pairs: [['GPU', 'Renders graphics'], ['Motherboard', 'Connects all the components'], ['NIC', 'Connects the PC to a network'], ['Heatsink / fan', 'Removes heat']], why: 'Every component has one main job.' },
      { type: 'choice', q: 'Which loses its data when the power is turned off?', options: ['SSD', 'HDD', 'RAM', 'USB flash drive'], answer: 2, why: 'RAM is volatile memory, so unsaved work is lost on power loss.' },
      { type: 'choice', q: 'Which component stores the operating system and your files long-term?', options: ['RAM', 'Storage drive (SSD or HDD)', 'CPU cache', 'Power supply'], answer: 1, why: 'Storage drives keep data without power.' },
    ],

    url: [
      { type: 'choice', q: 'Which link goes to the real example.com login page?', options: [
        'https://example.com.login-verify.net',
        'https://login.example.com',
        'http://examp1e.com',
        'https://example.com@secure-login.biz',
      ], answer: 1, why: 'The real domain is the part right before the first single "/" . Here it is example.com. The others hide a different domain.' },
      { type: 'classify', q: 'Does the link look safe or suspicious?', buckets: ['Looks safe', 'Suspicious'], items: [
        { t: 'https://www.wikipedia.org', b: 0, why: 'Correct, well-known domain over HTTPS.' },
        { t: 'http://secure-bank-login.xyz/verify', b: 1, why: 'No HTTPS, a strange domain, and a "verify" page.' },
        { t: 'https://g00gle.com/signin', b: 1, why: 'Zeros replace the letter o in a look-alike domain.' },
        { t: 'https://mail.google.com', b: 0, why: 'A legitimate subdomain of google.com.' },
      ] },
      { type: 'multi', q: 'Select ALL signs a website may be unsafe.', options: [
        'Browser warns the connection is not secure',
        'The domain name is misspelled',
        'Pop-ups claim your PC is infected',
        'You typed the official address yourself and it uses HTTPS',
      ], answers: [0, 1, 2], why: 'Typing the address yourself and seeing HTTPS is a good sign. Scary pop-ups are not.' },
    ],

    social: [
      { type: 'choice', q: 'A caller says they are "from IT" and need your password to fix your account. What do you do?', options: [
        'Give it: they are IT',
        'Refuse, hang up, and call the official IT number yourself',
        'Give them half the password',
        'Ask them to email you first',
      ], answer: 1, why: 'Real IT staff never need your password. Verify through an official channel.' },
      { type: 'choice', q: 'Someone without a badge asks you to hold the server-room door open. You...', options: [
        'Hold it: be polite',
        'Politely ask them to badge in or check with the admin',
        'Let them in if they sound confident',
        'Lend them your badge',
      ], answer: 1, why: 'Tailgating is a physical social-engineering trick. Security beats politeness here.' },
      { type: 'choice', q: 'You find a USB drive labeled "Exam Answers" in the parking lot. You...', options: [
        'Plug it in to see what is on it',
        'Hand it to IT or security without plugging it in',
        'Take it home',
        'Plug it into a lab PC only',
      ], answer: 1, why: 'Baiting: drives left on purpose can install malware the moment you plug them in.' },
      { type: 'classify', q: 'Social engineering or normal request?', buckets: ['Normal request', 'Social engineering'], items: [
        { t: 'Urgent call from "the dean" asking you to buy gift cards right now', b: 1, why: 'Authority plus urgency plus an unusual payment method.' },
        { t: 'Teacher announces a scheduled quiz in class', b: 0, why: 'Expected, normal, no pressure.' },
        { t: 'Message offering a prize if you confirm your login', b: 1, why: 'Rewards and credential requests are a trap.' },
        { t: 'IT announces planned maintenance on the official school channel', b: 0, why: 'Official channel and no sensitive request.' },
      ] },
    ],

    process: [
      { type: 'classify', q: 'Task Manager check: normal or suspicious?', buckets: ['Normal', 'Suspicious'], items: [
        { t: 'explorer.exe (Windows Explorer), 2% CPU', b: 0, why: 'A standard Windows process.' },
        { t: 'svch0st.exe running from C:\\Users\\Public\\Temp, 85% CPU', b: 1, why: 'Misspelled system name, odd folder, and heavy CPU use.' },
        { t: 'chrome.exe (browser), 5% CPU', b: 0, why: 'Expected for a running browser.' },
        { t: 'free_crypto_miner.exe, unknown publisher, 90% CPU', b: 1, why: 'Hidden crypto-miners burn your CPU for an attacker.' },
      ] },
      { type: 'multi', q: 'Select ALL signs a computer may have malware.', options: [
        'Unexpected pop-ups and sudden slowness',
        'Files renamed with a strange extension plus a ransom note',
        'Updates install normally and the fan is quiet',
        'The browser homepage changed without your action',
      ], answers: [0, 1, 3], why: 'Unexpected behavior is the clue. Normal updates and quiet running are healthy.' },
      { type: 'match', q: 'Match each malware type to what it does.', pairs: [['Virus', 'Attaches to files and spreads when run'], ['Ransomware', 'Locks your files and demands payment'], ['Spyware', 'Secretly watches what you do'], ['Trojan', 'Pretends to be useful software']], why: 'Knowing the type tells you how to respond.' },
      { type: 'choice', q: 'Which malware encrypts your files and demands payment?', options: ['Spyware', 'Ransomware', 'Adware', 'Firmware'], answer: 1, why: 'Ransomware locks data until a "ransom" is paid, so keep offline backups.' },
    ],
  },

  // Played when a crew member patches a vulnerable workstation
  patch: [
    { type: 'choice', q: 'This workstation runs an outdated app with a known flaw. What is the correct fix?', options: [
      'Apply the vendor security patch and restart the service',
      'Restart the PC only',
      'Disable the antivirus',
      'Ignore it until next semester',
    ], answer: 0, why: 'Patching removes the vulnerability. A restart alone does not.' },
    { type: 'order', q: 'Put the patching process in order.', steps: [
      'Identify the vulnerable system',
      'Test the patch',
      'Apply the patch',
      'Verify the fix',
      'Document the change',
    ], why: 'Testing and verifying prevent a patch from breaking things or failing silently.' },
    { type: 'classify', q: 'Patch it or leave it?', buckets: ['Patch now', 'Can wait'], items: [
      { t: 'Critical remote-code-execution flaw being exploited in the wild', b: 0, why: 'Actively exploited critical flaws come first.' },
      { t: 'A cosmetic theme update', b: 1, why: 'No security impact.' },
      { t: 'Security fix for the school portal login', b: 0, why: 'Internet-facing authentication needs prompt fixes.' },
      { t: 'A new emoji pack', b: 1, why: 'Not security related.' },
    ] },
  ],

  // Played to fix each sabotage (keys match shared/taskdefs.js SABOTAGES)
  fixes: {
    ddos: [
      { type: 'classify', q: 'DDoS in progress! Block the attack traffic, allow the real users.', buckets: ['Allow', 'Block'], items: [
        { t: '4,000 requests per second from a single IP address', b: 1, why: 'A single source flooding the server is easy to rate-limit or block.' },
        { t: 'A student loading the course portal', b: 0, why: 'Legitimate user.' },
        { t: 'Thousands of requests from many bot IPs with identical headers', b: 1, why: 'Identical bot-like traffic from many sources is a DDoS signature.' },
        { t: 'A teacher uploading grades', b: 0, why: 'Legitimate user.' },
      ] },
      { type: 'choice', q: 'What is the best immediate response to a DDoS attack?', options: [
        'Rate-limit and block attacking IPs, and use DDoS protection',
        'Unplug every student PC',
        'Reply to the attackers politely',
        'Reinstall the operating system',
      ], answer: 0, why: 'DDoS floods overwhelm a service. Filtering the bad traffic keeps it available.' },
    ],
    ransom: [
      { type: 'order', q: 'Ransomware recovery: put the steps in order.', steps: [
        'Isolate infected machines from the network',
        'Identify and remove the malware',
        'Restore files from a clean offline backup',
        'Change passwords and apply patches',
        'Report the incident',
      ], why: 'Contain first so it cannot spread, then clean, restore, and harden.' },
      { type: 'choice', q: 'The lab PCs are locked by ransomware. What do you do FIRST?', options: [
        'Isolate the infected machines from the network',
        'Pay the ransom',
        'Delete all backups',
        'Email the attacker',
      ], answer: 0, why: 'Containment stops the spread. Never pay before checking backups.' },
    ],
    router: [
      { type: 'order', q: 'The network is down. Troubleshoot in a sensible order.', steps: [
        'Check the cables and link lights',
        'Check the device has an IP address',
        'Check the gateway (router) is reachable',
        'Check DNS resolves names',
        'Test browsing a website',
      ], why: 'Work from the physical layer upward and test one thing at a time.' },
      { type: 'choice', q: 'Which device forwards traffic between different networks?', options: ['Hub', 'Router', 'Keyboard', 'Speaker'], answer: 1, why: 'Routers connect networks together, like your LAN and the internet.' },
    ],
    wifi: [
      { type: 'multi', q: 'The Wi-Fi was breached! Select ALL correct fixes.', options: [
        'Change the Wi-Fi password and use WPA3',
        'Remove unknown devices from the connected list',
        'Leave the network open so everyone can reach it',
        'Disable WPS and update the router firmware',
      ], answers: [0, 1, 3], why: 'Rotate secrets, kick unknown devices, and close known weaknesses.' },
    ],
  },
};
