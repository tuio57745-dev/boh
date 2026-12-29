# TubePlay Security Specification

## Data Invariants
1. Public `channels/{channelId}` documents never contain email or private PII; email lives strictly in `users/{userId}/private/info` readable and writable only by `request.auth.uid == userId`.
2. A `video` can only be created by a verified signed-in user whose `ownerId == channelId == request.auth.uid`, referencing an existing channel and updating `videoCount` atomically.
3. Likes (`videos/{videoId}/likes/{userId}` + `users/{userId}/likedVideos/{videoId}`) require atomic updates to `videos/{videoId}.likeCount` (`+1` or `-1`) enforced via `existsAfter` / `getAfter`.
4. Subscriptions (`channels/{channelId}/subscribers/{userId}` + `users/{userId}/subscriptions/{channelId}`) require atomic updates to `channels/{channelId}.subscriberCount` (`+1` or `-1`) enforced via `existsAfter` / `getAfter`.
5. Comments (`videos/{videoId}/comments/{commentId}`) can only be created by the verified author (`authorId == request.auth.uid`) and deleted only by the comment author or video owner.
6. Every document ID passes `isValidId` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), every string has explicit `.size()` limits, every array is bounded (`<= 20` keywords), and timestamps strictly require `request.time`.

## Dirty Dozen Adversarial Payloads
1. Create `channels/victim` with `ownerId: "victim"` while authenticated as `"attacker"` -> DENIED.
2. Create `channels/attacker` containing an extra shadow field `isVerified: true` -> DENIED.
3. Read `users/victim/private/info` while authenticated as `"attacker"` -> DENIED.
4. Create `videos/v1` with `videoUrl: "javascript:alert(1)"` -> DENIED.
5. Create `videos/v1` with `likeCount: 999999` -> DENIED.
6. Update `videos/v1` as non-owner changing `title` -> DENIED.
7. Update `videos/v1` adding ghost field `featured: true` -> DENIED.
8. Update `videos/v1` setting `likeCount: 999` without creating a like document -> DENIED.
9. Create `videos/v1/likes/victim` while authenticated as `"attacker"` -> DENIED.
10. Create `videos/v1/comments/c1` with `text` > 1000 characters -> DENIED.
11. Create `videos/v1/comments/c1` with forged `createdAt` in the past -> DENIED.
12. Create `channels/c1/subscribers/attacker` with `subscriberId: "victim"` -> DENIED.
