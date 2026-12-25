import React, {useContext, useEffect, useState} from 'react';
import {
  View,
  ScrollView,
  Image,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Alert,
  Platform,
  I18nManager,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ProfileAvatar} from '../components';
import DeleteAccountModal from '../components/DeleteAccountModal';
import BlockedUsersModal from '../components/BlockedUsersModal';
import {useBlockedUsers} from '../utils/blockedUsers';
import {Colors, BorderRadius, FontSizes} from '../constants/styles';
import {ContextHook} from '../hooks/ContextHook';
import {getHeaderTitle, isMarketingManager, subscriptionTypes} from '../utils/constant';
import {resolveProfileDisplayName} from '../utils/profileFields';
import {
  getUserCompanyLogoUrl,
  getUserProfileImageUrl,
} from '../utils/userProfileImage';
import {getCurrentUser, getFollowHubRows, toSubscriptionId} from '../utils/api';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import {flexStart} from '../utils/rtlLayout';
import {LinearGradient} from 'expo-linear-gradient';

const ELEVATE_VISION_LOGO = require('../assets/elevatevision/logo_white.png');

/** Which JS bundle is running: embedded in the build, or an OTA update id. */
function appBundleLabel() {
  if (Platform.OS === 'web') return '';
  try {
    const runtime = Updates.runtimeVersion || '';
    const id = Updates.updateId ? String(Updates.updateId).slice(0, 8) : '';
    const bundle =
      Updates.isEmbeddedLaunch || !id ? 'מובנה' : `עדכון ${id}`;
    return `גרסה ${runtime} · ${bundle}`;
  } catch {
    return '';
  }
}

/** Set URLs when pages are ready; empty string shows a short “בקרוב” alert */
const LEGAL_DEFAULTS = {
  termsOfUseUrl: '',
  accessibilityStatementUrl: '',
  supportEmail: 'info@pi2701.co.il',
};

// Figma node 74:6022 assets (messages pill / PiChat badge)
const PI_CHAT_BAR = require('../assets/menu/pichat.png');
/** Native asset 1076×144 — full-width bar; explicit height so web/native match Figma scale */
const PI_CHAT_BAR_HEIGHT = 60;

const MENU_ICONS = {
  edit: require('../assets/pencil-icon.png'),
  updates: require('../assets/menu/updates.png'),
  favorites: require('../assets/favorites-icon.png'),
  company: require('../assets/subscription-company-icon.png'),
  business: require('../assets/subscription-business-icon.png'),
  broker: require('../assets/subscription-broker-icon.png'),
  professional: require('../assets/subscription-professional-icon.png'),
  secret: require('../assets/lock-icon.png'),
  feedback: require('../assets/suggestions-icon.png'),
  terms: require('../assets/more-icons/icons-1.png'),
  accessibility: require('../assets/more-icons/icons-2.png'),
  contact: require('../assets/more-icons/icons-3.png'),
  cancel: require('../assets/more-icons/icons-4.png'),
  logout: require('../assets/logout-icon.png'),
};

/**
 * SettingsScreen Component
 * Settings/Options page with messages, subscriptions, and general settings
 */
const SettingsScreen = ({
  onClose,
  onOpenEditPublishAd,
  onOpenChat,
  onOpenSubscription,
  onLogout,
  onOpenLogin,
  onOpenSecretCodeRecovery,
  onOpenFavorites,
  onOpenPropertyAlerts,
  onOpenFeedback,
  onOpenElevateVision,
  onOpenSupportChat,
  onOpenTermsOfUse,
  onOpenPrivacyPolicy,
  onOpenAccessibilityStatement,
  onOpenAccessibilityMenu,
  onOpenOwnProfile,
  onEditProfile,
  unreadChatCount = 0,
  termsOfUseUrl = LEGAL_DEFAULTS.termsOfUseUrl,
  accessibilityStatementUrl = LEGAL_DEFAULTS.accessibilityStatementUrl,
  supportEmail = LEGAL_DEFAULTS.supportEmail,
  onOpenFollowHub,
  onOpenAgencyJoinCode,
  onOpenAgencyMembers,
}) => {
  const insets = useSafeAreaInsets();
  const {currentUser, setCurrentUser} = useContext(ContextHook);
  const isLoggedBroker =
    currentUser?.subscription_type === subscriptionTypes.broker;
  const isLoggedProfessional =
    currentUser?.subscription_type === subscriptionTypes.professional;
  const isLoggedCompany =
    currentUser?.subscription_type === subscriptionTypes.company ||
    currentUser?.subscription_type === subscriptionTypes.business;
  const isLoggedProjectMarketer =
    currentUser?.subscription_type === subscriptionTypes.projectMarketer;
  /** Team plans (5 / 10 seats) may issue join codes and manage their marketers. */
  const isMarketingManagerUser = isMarketingManager(currentUser);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [showBlockedUsers, setShowBlockedUsers] = useState(false);
  const blockedUsers = useBlockedUsers();
  const [followingPreviewRows, setFollowingPreviewRows] = useState([]);
  const [elevateSlotWidth, setElevateSlotWidth] = useState(0);
  const [followingPreviewLoading, setFollowingPreviewLoading] = useState(false);
  const viewerId = toSubscriptionId(
    currentUser?.id || currentUser?.subscription_id || currentUser?.owner_id,
  );

  const openUrlOrPlaceholder = async (url, titleHebrew) => {
    const u = url && String(url).trim();
    if (!u) {
      Alert.alert(titleHebrew, 'התוכן יהיה זמין בקרוב.');
      return;
    }
    try {
      const can = await Linking.canOpenURL(u);
      if (can) {
        await Linking.openURL(u);
      } else {
        Alert.alert(titleHebrew, 'לא ניתן לפתוח את הקישור.');
      }
    } catch (e) {
      Alert.alert(titleHebrew, 'לא ניתן לפתוח את הקישור.');
    }
  };

  const openContact = async () => {
    const email = supportEmail && String(supportEmail).trim();
    if (!email) {
      Alert.alert('צור קשר', 'התוכן יהיה זמין בקרוב.');
      return;
    }
    const mailto = `mailto:${email}`;
    try {
      await Linking.openURL(mailto);
    } catch (e) {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.href = mailto;
      } else {
        Alert.alert('צור קשר', email);
      }
    }
  };

  const handleLogout = () => {
    // setCurrentUser(null) below triggers the App-level effect that clears
    // the persisted session from secure storage — no manual cleanup needed here.

    // Clear current user state
    setCurrentUser(null);

    // Notify parent component
    if (onLogout) {
      onLogout();
    }
  };

  // Refresh subscription from API so profile_picture_url / company_logo_url are not stale vs AsyncStorage
  useEffect(() => {
    const email = currentUser?.email && String(currentUser.email).trim();
    if (!email) return;
    let cancelled = false;
    getCurrentUser(email)
      .then(data => {
        if (cancelled || !data?.success || !data.subscription) return;
        const sub = data.subscription;
        setCurrentUser(prev => {
          if (!prev) return prev;
          if (
            String(prev.email || '')
              .trim()
              .toLowerCase() !==
            String(sub.email || '')
              .trim()
              .toLowerCase()
          ) {
            return prev;
          }
          return {...prev, ...sub};
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUser?.email, setCurrentUser]);

  useEffect(() => {
    if (!viewerId) {
      setFollowingPreviewRows([]);
      setFollowingPreviewLoading(false);
      return;
    }
    let cancelled = false;
    setFollowingPreviewLoading(true);
    getFollowHubRows({
      userId: viewerId,
      viewerId,
      tab: 'following',
      q: '',
    })
      .then(data => {
        if (cancelled) return;
        const rows = Array.isArray(data?.rows) ? data.rows : [];
        setFollowingPreviewRows(rows.slice(0, 4));
      })
      .catch(() => {
        if (!cancelled) setFollowingPreviewRows([]);
      })
      .finally(() => {
        if (!cancelled) setFollowingPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewerId]);
  const handleSubscriptionPress = type => {
    if (onOpenSubscription) {
      onOpenSubscription(type);
    }
  };

  const settingsProfileDisplayName = currentUser
    ? resolveProfileDisplayName(currentUser)
    : '';
  const settingsProfilePhotoUrl = currentUser
    ? getUserProfileImageUrl(currentUser)
    : null;
  const settingsCompanyLogoUrl = currentUser
    ? getUserCompanyLogoUrl(currentUser)
    : null;
  const renderChevron = () => (
    <MaterialCommunityIcons name="chevron-left" size={20} color={'#A5A5A5'} />
  );
  const renderMenuIcon = type => {
    if (type === 'projectMarketer') {
      return (
        <View style={styles.menuIconDualBase}>
          <View style={styles.menuIconDualRow}>
            <Image
              source={MENU_ICONS.company}
              style={styles.menuIconDual}
              resizeMode="contain"
            />
            <Image
              source={MENU_ICONS.broker}
              style={styles.menuIconDual}
              resizeMode="contain"
            />
          </View>
        </View>
      );
    }
    return (
      <View style={styles.menuIconBase}>
        <Image
          source={MENU_ICONS[type]}
          style={styles.menuIconSingle}
          resizeMode="contain"
        />
      </View>
    );
  };
  const openBrokerUpdates = () => {
    onOpenPropertyAlerts?.();
  };

  return (
    <>
    <ScrollView
      style={styles.settingsScreen}
      contentContainerStyle={[
        styles.contentContainer,
        {paddingTop: insets.top + 10},
      ]}
      showsVerticalScrollIndicator={false}>
      {/* Header with X button */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.closeButton}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
          <Text style={styles.closeIcon}>✕</Text>
        </TouchableOpacity>
        <View style={styles.logoSection}>
          <Image
            source={require('../assets/logo.png')}
            style={styles.logoIcon}
            resizeMode="contain"
          />
          <Image
            source={require('../assets/its-just-simple.png')}
            style={styles.sloganImage}
            resizeMode="contain"
          />
        </View>
      </View>

      {currentUser ? (
        <View style={styles.profileCard}>
          <View style={styles.profileContentRow}>
            <TouchableOpacity
              style={styles.editIconButton}
              onPress={() => onEditProfile && onEditProfile()}
              hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
              activeOpacity={0.7}>
              <Image
                source={require('../assets/pencil-icon.png')}
                style={styles.profileEditIcon}
                resizeMode="contain"
                tintColor={Colors.white100}
              />
            </TouchableOpacity>
            <View style={styles.profileMainInfoWrap}>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {settingsProfileDisplayName}
                </Text>
                {currentUser.email ? (
                  <Text style={styles.profileEmail} numberOfLines={1}>
                    {currentUser.email}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity
                onPress={() => onOpenOwnProfile && onOpenOwnProfile()}
                activeOpacity={0.8}>
                <ProfileAvatar
                  uri={settingsProfilePhotoUrl}
                  fallbackUri={settingsCompanyLogoUrl}
                  name={settingsProfileDisplayName}
                  size={82}
                  subscriptionType={currentUser}
                  fallbackResizeMode="contain"
                />
              </TouchableOpacity>
            </View>
          </View>
          {currentUser.subscription_type !== subscriptionTypes.user &&
          currentUser.subscriber_number != null &&
          String(currentUser.subscriber_number).trim() !== '' ? (
            <>
              <View style={styles.profileDivider} />
              <View style={styles.profileBottom}>
                <Text style={styles.subscriberNumber}>
                  {String(currentUser.subscriber_number)}
                </Text>
                <Text style={styles.subscriberNumberLabel}>מספר חשבון</Text>
              </View>
            </>
          ) : null}
        </View>
      ) : null}

      {/* Messages/Ads Section */}
      <View style={styles.section}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onOpenChat}
          style={styles.buttonsImageWrap}>
          <Image
            source={PI_CHAT_BAR}
            style={styles.buttonsImage}
            resizeMode="contain"
          />
          {unreadChatCount > 0 ? (
            <View
              style={styles.chatBadge}
              accessibilityRole="text"
              accessibilityLabel={`הודעות חדשות: ${unreadChatCount > 99 ? 'יותר מ־99' : unreadChatCount}`}>
              <Text style={styles.chatBadgeText} numberOfLines={1}>
                {unreadChatCount > 99 ? '99+' : String(unreadChatCount)}
              </Text>
            </View>
          ) : null}
        </TouchableOpacity>
        {currentUser && viewerId ? (
          <TouchableOpacity
            style={styles.followingPreviewWrap}
            activeOpacity={0.8}
            onPress={() => onOpenFollowHub && onOpenFollowHub('following')}>
            <Text style={styles.followingPreviewTitle}>במעקב</Text>
            <View style={styles.followingPreviewAvatars}>
              {followingPreviewLoading ? (
                <Text style={styles.followingPreviewHint}>...</Text>
              ) : followingPreviewRows.length === 0 ? (
                <Text style={styles.followingPreviewHint}>
                  אין עדיין מעקבים
                </Text>
              ) : (
                followingPreviewRows.map((row, idx) => {
                  const raw =
                    row?.image_url ||
                    getUserProfileImageUrl(row) ||
                    row?.profile_image_url ||
                    row?.profile_picture_url ||
                    null;
                  return (
                    <View
                      key={
                        row?.id ||
                        row?.subscription_id ||
                        `following-preview-${idx}`
                      }
                      style={styles.followingPreviewAvatarWrap}>
                      <ProfileAvatar
                        uri={raw}
                        name={row?.name}
                        size={31}
                        showRing={false}
                        imageStyle={styles.followingPreviewAvatar}
                      />
                    </View>
                  );
                })
              )}
            </View>
          </TouchableOpacity>
        ) : null}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>ניהול המודעות</Text>
          <TouchableOpacity
            style={[styles.cardItem, styles.cardItemDivider]}
            onPress={onOpenEditPublishAd}>
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>ערוך / פרסם</Text>
              {renderMenuIcon('edit')}
            </View>
          </TouchableOpacity>
          {isLoggedBroker ? (
            <TouchableOpacity
              style={[styles.cardItem, styles.cardItemDivider]}
              onPress={openBrokerUpdates}>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>
                  עדכון נכסים חדשים שעולים
                </Text>
                {renderMenuIcon('updates')}
              </View>
            </TouchableOpacity>
          ) : null}
          {isMarketingManagerUser ? (
            <>
              <TouchableOpacity
                style={[styles.cardItem, styles.cardItemDivider]}
                onPress={() => onOpenAgencyJoinCode && onOpenAgencyJoinCode()}>
                {renderChevron()}
                <View style={styles.cardItemTextWrap}>
                  <Text style={styles.cardItemText}>צור קוד הצטרפות</Text>
                  {renderMenuIcon('secret')}
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.cardItem, styles.cardItemDivider]}
                onPress={() => onOpenAgencyMembers && onOpenAgencyMembers()}>
                {renderChevron()}
                <View style={styles.cardItemTextWrap}>
                  <Text style={styles.cardItemText}>ניהול משווקים</Text>
                  {renderMenuIcon('projectMarketer')}
                </View>
              </TouchableOpacity>
            </>
          ) : null}
          <TouchableOpacity
            style={styles.cardItem}
            onPress={() => onOpenFavorites && onOpenFavorites()}>
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>מועדפים</Text>
              {renderMenuIcon('favorites')}
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Partner: Elevate Vision virtual tours — for everyone, signed in or not */}
      <View style={[styles.section, styles.elevateSection]}>
        <View
          style={styles.elevateBarSlot}
          onLayout={e => setElevateSlotWidth(e.nativeEvent.layout.width)}>
          {elevateSlotWidth > 0 ? (() => {
            // Same footprint as the Pi Chat bar image (1076x144, pill at x 5-1069,
            // y 8-136), drawn with resizeMode contain inside a PI_CHAT_BAR_HEIGHT box.
            const imgW = Math.min(
              elevateSlotWidth,
              PI_CHAT_BAR_HEIGHT * (1076 / 144),
            );
            const k = imgW / 1076;
            // Owner asked for it a bit bigger than the הודעות bar: 20% taller, same width.
            const barH = 128 * k * 1.2;
            return (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => onOpenElevateVision && onOpenElevateVision()}
                style={[
                  styles.elevateBarWrap,
                  {width: 1064 * k, height: barH, borderRadius: barH / 2},
                ]}
                accessibilityRole="button"
                accessibilityLabel="הפקת סיור וירטואלי Elevate Vision">
                <LinearGradient
                  colors={['#2E2E33', '#0B0B0D', '#000000']}
                  start={{x: 0.5, y: 0}}
                  end={{x: 0.5, y: 1}}
                  style={[styles.elevateBar, {paddingHorizontal: 60 * k}]}>
                  <Text style={styles.elevateBarText}>
                    הפקת סיור וירטואלי
                  </Text>
                  <Image
                    source={ELEVATE_VISION_LOGO}
                    style={{height: barH * 0.56, width: barH * 0.56 * (444 / 153)}}
                    resizeMode="contain"
                  />
                </LinearGradient>
              </TouchableOpacity>
            );
          })() : null}
        </View>
      </View>

      {/* Subscriptions Section — guests only; hidden for all signed-in account types */}
      {!currentUser ? (
        <View style={styles.section}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>חשבון עסקי</Text>
            <TouchableOpacity
              style={[styles.cardItem, styles.cardItemDivider]}
              onPress={() =>
                handleSubscriptionPress(subscriptionTypes.company)
              }>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>חשבון לחברות</Text>
                {renderMenuIcon('company')}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.cardItem, styles.cardItemDivider]}
              onPress={() =>
                handleSubscriptionPress(subscriptionTypes.business)
              }>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>חשבון לעסקים</Text>
                {renderMenuIcon('business')}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.cardItem, styles.cardItemDivider]}
              onPress={() => handleSubscriptionPress(subscriptionTypes.broker)}>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>חשבון למתווכים</Text>
                {renderMenuIcon('broker')}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.cardItem, styles.cardItemDivider]}
              onPress={() =>
                handleSubscriptionPress(subscriptionTypes.professional)
              }>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>חשבון לבעלי מקצוע</Text>
                {renderMenuIcon('professional')}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cardItem}
              onPress={() =>
                handleSubscriptionPress(subscriptionTypes.projectMarketer)
              }>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>
                  {getHeaderTitle(subscriptionTypes.projectMarketer)}
                </Text>
                {renderMenuIcon('projectMarketer')}
              </View>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* General Settings Section */}
      <View style={styles.section}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>כללי</Text>
          {currentUser &&
          currentUser.email &&
          (isLoggedBroker ||
            isLoggedProfessional ||
            isLoggedCompany ||
            isLoggedProjectMarketer) ? (
            <TouchableOpacity
              style={[styles.cardItem, styles.cardItemDivider]}
              onPress={() =>
                onOpenSecretCodeRecovery && onOpenSecretCodeRecovery()
              }>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>שכחתי סיסמה</Text>
                {renderMenuIcon('secret')}
              </View>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={[styles.cardItem, styles.cardItemDivider]}
            onPress={() => onOpenSupportChat && onOpenSupportChat()}>
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>עזרה בצ׳אט</Text>
              {renderMenuIcon('contact')}
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.cardItem, styles.cardItemDivider]}
            onPress={() => onOpenFeedback && onOpenFeedback()}>
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>הצעות לשיפור</Text>
              {renderMenuIcon('feedback')}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.cardItem, styles.cardItemDivider]}
            onPress={() => {
              const u = termsOfUseUrl && String(termsOfUseUrl).trim();
              if (u) {
                openUrlOrPlaceholder(termsOfUseUrl, 'תנאי שימוש');
              } else if (onOpenTermsOfUse) {
                onOpenTermsOfUse();
              } else {
                openUrlOrPlaceholder('', 'תנאי שימוש');
              }
            }}
            activeOpacity={0.8}>
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>תנאי שימוש</Text>
              {renderMenuIcon('terms')}
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.cardItem, styles.cardItemDivider]}
            onPress={() => onOpenPrivacyPolicy && onOpenPrivacyPolicy()}
            activeOpacity={0.8}>
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>מדיניות פרטיות</Text>
              {renderMenuIcon('terms')}
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.cardItem, styles.cardItemDivider]}
            onPress={() => {
              const u =
                accessibilityStatementUrl &&
                String(accessibilityStatementUrl).trim();
              if (u) {
                openUrlOrPlaceholder(accessibilityStatementUrl, 'הצהרת נגישות');
              } else if (onOpenAccessibilityStatement) {
                onOpenAccessibilityStatement();
              } else {
                openUrlOrPlaceholder('', 'הצהרת נגישות');
              }
            }}
            activeOpacity={0.8}>
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>הצהרת נגישות</Text>
              {renderMenuIcon('accessibility')}
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.cardItem, styles.cardItemDivider]}
            onPress={openContact}
            activeOpacity={0.8}>
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>צור קשר</Text>
              {renderMenuIcon('contact')}
            </View>
          </TouchableOpacity>
          {currentUser && blockedUsers.length ? (
            <TouchableOpacity
              style={[styles.cardItem, styles.cardItemDivider]}
              onPress={() => setShowBlockedUsers(true)}
              activeOpacity={0.8}>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>משתמשים חסומים</Text>
                {renderMenuIcon('secret')}
              </View>
            </TouchableOpacity>
          ) : null}
          {currentUser?.id ? (
            <TouchableOpacity
              style={[styles.cardItem, styles.cardItemDivider]}
              onPress={() => setShowDeleteAccount(true)}
              activeOpacity={0.8}>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>מחיקת חשבון</Text>
                {renderMenuIcon('cancel')}
              </View>
            </TouchableOpacity>
          ) : null}

          {currentUser ? (
            <TouchableOpacity style={styles.cardItem} onPress={handleLogout}>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>התנתק</Text>
                {renderMenuIcon('logout')}
              </View>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.cardItem} onPress={onOpenLogin}>
              {renderChevron()}
              <View style={styles.cardItemTextWrap}>
                <Text style={styles.cardItemText}>התחבר</Text>
                {renderMenuIcon('secret')}
              </View>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.cardItem}
            onPress={() =>
              onOpenAccessibilityMenu
                ? onOpenAccessibilityMenu()
                : onOpenAccessibilityStatement &&
                  onOpenAccessibilityStatement()
            }
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="נגישות">
            {renderChevron()}
            <View style={styles.cardItemTextWrap}>
              <Text style={styles.cardItemText}>נגישות</Text>
              {renderMenuIcon('accessibility')}
            </View>
          </TouchableOpacity>
        </View>
      </View>
      {appBundleLabel() ? (
        <Text style={styles.bundleLabel}>{appBundleLabel()}</Text>
      ) : null}
    </ScrollView>
    <DeleteAccountModal
      visible={showDeleteAccount}
      onClose={() => setShowDeleteAccount(false)}
      currentUser={currentUser}
      onDeleted={() => {
        setShowDeleteAccount(false);
        handleLogout();
        setTimeout(() => Alert.alert('החשבון נמחק', 'החשבון והתוכן שלך נמחקו.'), 400);
      }}
    />
    <BlockedUsersModal
      visible={showBlockedUsers}
      onClose={() => setShowBlockedUsers(false)}
    />
    </>
  );
};

const styles = StyleSheet.create({
  bundleLabel: {
    textAlign: 'center',
    color: '#9A9A9A',
    fontSize: 11,
    marginTop: 4,
    marginBottom: 24,
  },
  settingsScreen: {
    flex: 1,
    backgroundColor: Colors.blue100,
    width: '100%',
    maxWidth: 414,
    alignSelf: 'center',
  },
  contentContainer: {
    // flex: 1,
    paddingBottom: 40,
    paddingHorizontal: 24,
    gap: 24,
  },
  header: {
    width: '100%',
    minHeight: 106,
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
    overflow: 'visible',
  },
  closeButton: {
    position: 'absolute',
    top: 20,
    right: 0,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  closeIcon: {
    fontSize: 18,
    color: Colors.white100,
    fontWeight: '300',
    lineHeight: 20,
  },
  logoSection: {
    width: 318,
    alignItems: 'center',
    gap: 14,
  },
  logoIcon: {
    width: 82,
    height: 78,
    flexShrink: 0,
  },
  // Figma node 7:23338 — 135x14 cap box, 17 tall once the "J" descender is included.
  sloganImage: {
    width: 135,
    height: 17,
    flexShrink: 0,
  },
  section: {
    width: '100%',
    gap: 12,
  },
  // Owner: less black space above/below the bar (the parent column spaces sections apart).
  elevateSection: {
    marginVertical: -10,
  },
  elevateBarSlot: {
    width: '100%',
    minHeight: PI_CHAT_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  elevateBarWrap: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  elevateBar: {
    flex: 1,
    // forceRTL on native: first child (the title) sits on the physical right, like "הודעות".
    flexDirection: Platform.OS === 'web' ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  elevateBarText: {
    // Same face and size as the menu rows (cardItemText, e.g. מנוי לחברות).
    fontSize: 16,
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
    color: '#FFFFFF',
  },
  buttonsImageWrap: {
    width: '100%',
    minHeight: PI_CHAT_BAR_HEIGHT,
    position: 'relative',
    overflow: 'visible',
  },
  buttonsImage: {
    width: '100%',
    height: PI_CHAT_BAR_HEIGHT,
    minHeight: PI_CHAT_BAR_HEIGHT,
    overflow: 'visible',
  },
  followingPreviewWrap: {
    width: '100%',
    marginTop: 2,
    marginBottom: 2,
    alignItems: flexStart,
    gap: 8,
  },
  followingPreviewTitle: {
    color: Colors.yellowIcons,
    fontSize: 16,
    lineHeight: 20,
    fontFamily: 'Rubik-Regular',
    textAlign: 'left',
    alignSelf: flexStart,
  },
  followingPreviewAvatars: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 34,
  },
  followingPreviewAvatarWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FEE787',
    overflow: 'hidden',
    backgroundColor: '#1E1D27',
  },
  followingPreviewAvatar: {
    width: '100%',
    height: '100%',
  },
  followingPreviewHint: {
    color: '#8C85B3',
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'Rubik-Regular',
    textAlign: 'left',
  },
  chatBadge: {
    position: 'absolute',
    top: -6,
    left: 3,
    minWidth: 24,
    height: 24,
    minHeight: 24,
    borderRadius: 12,
    backgroundColor: '#5EEAD4',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
    zIndex: 10,
    elevation: 6,
  },
  chatBadgeText: {
    color: '#1a1a2e',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Rubik-Medium',
    includeFontPadding: false,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#2b2a39',
    borderRadius: 12,
    padding: 18,
    gap: 24,
  },
  cardTitle: {
    fontSize: FontSizes.fs18,
    color: Colors.textSecondary,
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
    marginBottom: -8,
    textAlign: 'left',
  },
  cardItem: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    minHeight: 28,
    paddingVertical: 0,
    gap: 10,
    justifyContent: 'space-between',
  },
  cardItemDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#222132',
    paddingBottom: 16,
  },
  chevron: {
    width: 5,
    height: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronIcon: {
    width: 6,
    height: 11,
  },
  cardItemTextWrap: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  cardItemText: {
    // flex: 1,
    fontSize: 16,
    color: Colors.white100,
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
    lineHeight: 32,
    textAlign: 'left',
  },
  menuIconBase: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  menuIconSingle: {
    width: 24,
    height: 24,
  },
  menuIconDualBase: {
    width: 50,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  menuIconDualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  menuIconDual: {
    width: 22,
    height: 22,
  },
  profileCard: {
    backgroundColor: '#2b2a39',
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FEE787',
    minHeight: 113,
    shadowColor: '#595132',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.4,
    shadowRadius: 30,
    elevation: 6,
  },
  editIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2b2a39',
    marginTop: 2,
  },
  profileEditIcon: {
    width: 26.667,
    height: 26.667,
  },
  profileContentRow: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 10,
  },
  profileMainInfoWrap: {
    flex: 1,
    // minWidth: 0,
    flexDirection: 'row-reverse',
    // alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
  },
  profilePictureContainer: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 3,
    borderColor: Colors.yellowIcons,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2b2a39',
  },
  /** Gradient gold ring for the profile avatar, matches the Figma 1:1 (gold gradient 4.5% → 50.7% → 88.3%). */
  profilePictureRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Dark inner mask so the gold gradient reads as a ring, with a visible gap around the photo. */
  profilePictureInnerWrap: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#2b2a39',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  profileInfo: {
    flex: 1,
    // maxWidth: 200,
    alignItems: flexStart,
    justifyContent: 'center',
    gap: 4,
  },
  profileName: {
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
    color: Colors.textSecondary,
    textAlign: 'left',
    width: '100%',
  },
  profileEmail: {
    fontSize: 14,
    color: 'rgba(210,208,220,0.5)',
    textAlign: 'left',
    letterSpacing: 0.5447,
    lineHeight: 16,
    width: '100%',
  },
  profilePicture: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
  },
  profilePicturePlaceholder: {
    backgroundColor: '#1e1d27',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profilePicturePlaceholderText: {
    fontSize: 22,
    fontWeight: '500',
    color: Colors.white100,
  },
  profileDivider: {
    height: 1,
    backgroundColor: '#3A394A',
    marginTop: 10,
    marginBottom: 10,
  },
  profileBottom: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subscriberNumber: {
    fontSize: 14,
    lineHeight: 16,
    letterSpacing: 0.5447,
    color: Colors.white100,
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
  },
  subscriberNumberLabel: {
    fontSize: 14,
    lineHeight: 16,
    letterSpacing: 0.5447,
    color: Colors.white100,
    fontFamily: 'Rubik-Regular',
    fontWeight: '400',
  },
});

export default SettingsScreen;
