import fs from 'node:fs';
import assert from 'node:assert';

// Lightweight static verification stub for TubePlay Dirty Dozen rules invariants.
const rules = fs.readFileSync('firestore.rules', 'utf8');

assert(rules.includes("rules_version = '2';"), 'Rules version 2 required');
assert(rules.includes('allow read, write: if false;'), 'Default deny safety net required');
assert(rules.includes('isValidChannel(incoming())'), 'Channel validation blueprint required');
assert(rules.includes('isValidVideo(incoming())'), 'Video validation blueprint required');
assert(rules.includes('isValidComment(incoming(), videoId)'), 'Comment validation blueprint required');
assert(rules.includes('isValidPrivateInfo(incoming())'), 'Private PII validation required');
assert(rules.includes('existsAfter(/databases/$(database)/documents/videos/$(videoId)/likes/$(request.auth.uid))'), 'Atomic like guard required');
assert(rules.includes('existsAfter(/databases/$(database)/documents/channels/$(channelId)/subscribers/$(request.auth.uid))'), 'Atomic subscribe guard required');
assert(rules.includes('incoming().createdAt == request.time'), 'Strict server timestamp on create required');
assert(rules.includes('incoming().updatedAt == request.time'), 'Strict server timestamp on update required');
console.log('firestore.rules static assertions passed');
