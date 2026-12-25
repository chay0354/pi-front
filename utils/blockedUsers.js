import {useSyncExternalStore} from 'react';

/**
 * People the signed-in user blocked, kept in memory so every list can drop
 * their content at once. Loading and changing the list is in utils/api.js
 * (loadBlockedUsers / blockUser / unblockUser); the server enforces the same
 * list for chat and comments.
 */
let blocked = [];
let ids = new Set();
const listeners = new Set();

const norm = value => String(value || '').trim().toLowerCase();

export const getBlockedUsers = () => blocked;

export function setBlockedUsers(rows) {
  if (!rows.length && !blocked.length) return;
  blocked = rows;
  ids = new Set(rows.map(row => norm(row.subscription_id)));
  listeners.forEach(notify => notify());
}

export function isBlockedUser(subscriptionId) {
  return ids.size > 0 && ids.has(norm(subscriptionId));
}

const listingOwner = row => row?.subscription_id || row?.owner_id;

/** Drops rows owned by a blocked account; returns the same array when nothing changes. */
export function withoutBlocked(rows, ownerOf = listingOwner) {
  if (!ids.size || !Array.isArray(rows)) return rows;
  const kept = rows.filter(row => !isBlockedUser(ownerOf(row)));
  return kept.length === rows.length ? rows : kept;
}

const subscribe = notify => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

/** Re-renders the caller whenever the list changes. */
export function useBlockedUsers() {
  return useSyncExternalStore(subscribe, getBlockedUsers, getBlockedUsers);
}
