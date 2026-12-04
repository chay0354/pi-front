import {createContext, useContext} from 'react';
import {getCurrentUser, getSubscription, toSubscriptionId} from '../api/client';
import {enrichListingForUserProfile} from './lib/enrichListingForUserProfile';
import {isAdsListingRecord} from './lib/listingShape';
import {getUserProfileImageUrl} from './lib/userProfileImage';
import {isCompanySubscriptionType, subscriptionTypes} from './lib/constant';

/**
 * `open(payload)` pushes a full-screen profile; `active` is false while a
 * profile covers the current screen (pause its videos and key handlers).
 */
export const ProfileNavContext = createContext({open: () => {}, active: true, current: null});

export const useProfileNav = () => useContext(ProfileNavContext);

/** Mobile App.mergeListingWithProfileContext. */
function mergeListingWithProfileContext(listing, base, extras = {}) {
  return {
    ...listing,
    ...extras,
    subscription_id: listing.subscription_id || listing.owner_id || base?.subscription_id || base?.owner_id,
    owner_id: listing.owner_id || listing.subscription_id || base?.owner_id || base?.subscription_id,
    creator_name:
      listing.creator_name || base?.creator_name || base?.name || base?.business_name || base?.broker_office_name,
    creator_email: listing.creator_email || base?.creator_email || base?.email,
    creator_profile_image_url: listing.creator_profile_image_url || getUserProfileImageUrl(base),
    company_logo_url: listing.company_logo_url || base?.company_logo_url || null,
    subscription_type: listing.subscription_type || listing.creator_subscription_type || base?.subscription_type,
  };
}

/** Mobile App.openListingAdProfile — null when the listing has no id. */
export function listingAdProfilePayload(listing, {base = null, extras = {}} = {}) {
  const listingId = listing?.id != null ? String(listing.id).trim() : '';
  if (!listingId) return null;
  return enrichListingForUserProfile(mergeListingWithProfileContext(listing, base, extras));
}

/** Feed card avatar / grid card (mobile TikTokFeedScreen → onOpenUserProfile). */
export function feedListingProfilePayload(listing, base = null) {
  if (!listing || typeof listing !== 'object') return listing;
  const payload = {...listing, _fromTikTokPost: true};
  const isFeedPost =
    payload.feed_post === true ||
    payload.isPostEntry === true ||
    String(payload.propertyTypeRaw || payload.propertyType || '').toLowerCase() === 'post';
  const isCompanyListing = isCompanySubscriptionType(payload.subscription_type || payload.creator_subscription_type);
  if (isAdsListingRecord(payload) && !isFeedPost) {
    return listingAdProfilePayload(payload, {
      base,
      extras: {_fromTikTokPost: true, ...(isCompanyListing ? {_forceListingAdProfile: true} : {})},
    });
  }
  return enrichListingForUserProfile(payload);
}

/** Home פרויקט נבחר (mobile onOpenFeatureListing). */
export function featuredProjectProfilePayload(listing, base = null) {
  return listingAdProfilePayload(listing, {
    base,
    extras: {_fromTikTokPost: true, _fromHomeFeatureProject: true, _forceListingAdProfile: true},
  });
}

/**
 * Pi Chat header → the person's account (mobile openUserProfileFromChatPeer).
 * A company chat started from a post must open the company profile, not the post.
 */
export async function resolveChatPeerProfile(peer = {}) {
  const refRaw = peer?.userRef != null ? String(peer.userRef).trim() : '';
  const emailRaw =
    peer?.email != null && String(peer.email).trim()
      ? String(peer.email).trim().toLowerCase()
      : refRaw.includes('@')
        ? refRaw.toLowerCase()
        : '';
  let sid = toSubscriptionId(peer?.subscriptionId) || toSubscriptionId(refRaw);
  if (!sid && emailRaw) {
    try {
      const res = await getCurrentUser(emailRaw);
      sid = toSubscriptionId(res?.subscription?.id);
    } catch {
      sid = null;
    }
  }
  if (!sid) return null;
  let subscription = null;
  try {
    const subRes = await getSubscription(sid);
    subscription = subRes?.subscription || null;
  } catch {
    subscription = null;
  }
  const imageUrl =
    peer?.profileImageUrl ||
    subscription?.profile_picture_url ||
    subscription?.company_logo_url ||
    null;
  return {
    ...(subscription || {}),
    id: sid,
    subscription_id: sid,
    owner_id: sid,
    name: subscription?.name || peer?.name || null,
    business_name: subscription?.business_name || peer?.name || null,
    contact_person_name: subscription?.contact_person_name || null,
    creator_name: peer?.name || subscription?.business_name || subscription?.name || null,
    creator_profile_image_url: imageUrl,
    profile_picture_url: imageUrl,
    profileImageUrl: imageUrl,
    company_logo_url: subscription?.company_logo_url || null,
    subscription_type: subscription?.subscription_type || peer?.subscriptionType || null,
    email: subscription?.email || emailRaw || null,
    _fromChatProfile: true,
    _forceListingAdProfile: false,
    _fromHomeFeatureProject: false,
    _fromCompanyProjects: false,
    _fromTikTokPost: false,
    _fromProfessionalsDirectory: false,
  };
}

/** בעלי מקצוע directory row (mobile ProfessionalsDirectoryScreen → onOpenProfessional). */
export function directoryProfilePayload(professional) {
  const subType = String(professional?.subscription_type || '').trim().toLowerCase();
  return {
    ...professional,
    _fromProfessionalsDirectory: true,
    _forceListingAdProfile: false,
    subscription_id: professional?.id || null,
    owner_id: professional?.id || null,
    creator_name: professional?.display_name || professional?.name || null,
    creator_profile_image_url: professional?.profile_image_url || null,
    profile_picture_url: professional?.profile_image_url || null,
    subscription_type: subType === 'broker' ? subscriptionTypes.broker : subscriptionTypes.professional,
    activity_regions: professional?.activity_regions || null,
    specializations: professional?.specializations || null,
  };
}
