"use strict";

/** Only SSD and institution leadership may view another user's full profile. */
const PRIVILEGED_VIEWER_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION"
]);

function normalizeRole(role = "") {
  return String(role || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
}

function canViewOtherUserDetails(viewerRole, viewerId, targetUserId) {
  if (Number(viewerId) === Number(targetUserId)) return true;
  return PRIVILEGED_VIEWER_ROLES.has(normalizeRole(viewerRole));
}

function canListAllInstitutionUsers(viewerRole) {
  return PRIVILEGED_VIEWER_ROLES.has(normalizeRole(viewerRole));
}

module.exports = {
  canViewOtherUserDetails,
  canListAllInstitutionUsers,
  PRIVILEGED_VIEWER_ROLES
};
