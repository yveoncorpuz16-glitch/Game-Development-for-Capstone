/* Task + sabotage metadata shared by server and client. Quiz questions live in public/content.js */
(function (root) {
  'use strict';

  // at = station types where this task can be assigned
  const TASKS = [
    { id: 'phish',    name: 'Triage Suspicious Emails',   skill: 'Phishing & Email Safety', at: ['ws', 'kiosk'] },
    { id: 'password', name: 'Set a Strong Password',      skill: 'Password Security',       at: ['ws'] },
    { id: 'updates',  name: 'Install Security Updates',   skill: 'Patching & Updates',      at: ['ws'] },
    { id: 'twofa',    name: 'Enable 2-Factor Login',      skill: 'Account Security',        at: ['ws', 'kiosk'] },
    { id: 'backup',   name: 'Run the Nightly Backup',     skill: 'Backup & Recovery',       at: ['srv'] },
    { id: 'firewall', name: 'Review Firewall Rules',      skill: 'Network Security',        at: ['router'] },
    { id: 'wifi',     name: 'Harden the Wi-Fi',           skill: 'Network Security',        at: ['net'] },
    { id: 'files',    name: 'Organize Student Files',     skill: 'Computer Literacy',       at: ['ws', 'kiosk'] },
    { id: 'hardware', name: 'Identify PC Components',     skill: 'Computer Literacy',       at: ['srv', 'ws'] },
    { id: 'url',      name: 'Verify Website Links',       skill: 'Safe Browsing',           at: ['ws', 'kiosk'] },
    { id: 'social',   name: 'Handle a Suspicious Call',   skill: 'Social Engineering',      at: ['console', 'kiosk'] },
    { id: 'process',  name: 'Scan Running Processes',     skill: 'Malware Awareness',       at: ['ws'] },
  ];

  const SABOTAGES = {
    ddos:   { name: 'DDoS Attack',            desc: 'Traffic flood! Go to the Firewall Appliance and block the attackers.', station: 'rt2',  fix: 'ddos',   skill: 'Incident Response' },
    ransom: { name: 'Ransomware Lockscreen',  desc: 'Screens are locked! Restore from a clean backup at the Backup Server.', station: 'srv1', fix: 'ransom', skill: 'Incident Response', blind: true },
    router: { name: 'Router Disconnect',      desc: 'The core router is down! Restore connectivity at the Core Router.',   station: 'rt1',  fix: 'router', skill: 'Incident Response' },
    wifi:   { name: 'Unsecured Wi-Fi Breach', desc: 'Rogue access! Secure the Wi-Fi at the Wi-Fi Controller.',              station: 'net1', fix: 'wifi',   skill: 'Incident Response' },
  };

  const EXTRA_SKILLS = ['Incident Response', 'Patching & Updates'];

  const api = { TASKS, SABOTAGES, EXTRA_SKILLS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TASKDEFS = api;
})(typeof window !== 'undefined' ? window : globalThis);
