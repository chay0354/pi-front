import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  FlatList,
  Animated,
  Easing,
  Platform,
  Dimensions,
  I18nManager,
  Alert,
} from 'react-native';
import {IOS_LOOK} from '../utils/platformLook';
import {LinearGradient} from 'expo-linear-gradient';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {Colors} from '../constants/styles';
import {
  getChatConversations,
  recordListingShare,
  sendChatMessage,
  sendGroupChatMessage,
} from '../utils/api';
import {getUserProfileImageUrl} from '../utils/userProfileImage';
import {normalizeChatAvatarUrl} from '../utils/chatAvatar';
import ChatListRowAvatar, {
  CHAT_GROUP_AVATAR_PLACEHOLDER,
  CHAT_LIST_AVATAR_PLACEHOLDER,
} from './ChatListRowAvatar';
import ShareBrandIcon from './ShareBrandIcon';
import {resolveAdVideoUri} from '../utils/videoPlayback';
import {flexStart} from '../utils/rtlLayout';
import FeedPostPreviewMedia from './FeedPostPreviewMedia';
import {usePostFrameAspect} from '../utils/postFrame';
import {
  EXTERNAL_SHARE_PLATFORMS,
  listingIdForShare,
  shareListingToPlatform,
} from '../utils/externalShare';

const {height: SCREEN_HEIGHT} = Dimensions.get('window');
const SHEET_HEIGHT = Math.min(700, Math.round(SCREEN_HEIGHT * 0.88));

const GOLD_GRADIENT = ['#FFE56A', '#F7C63A', '#E5A80F'];
const GOLD_GRADIENT_LOCATIONS = [0.0456, 0.5076, 0.8831];

const pickUrl = v => {
  if (!v) return null;
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'object') {
    return (
      (typeof v.uri === 'string' && v.uri.trim()) ||
      (typeof v.image_url === 'string' && v.image_url.trim()) ||
      (typeof v.url === 'string' && v.url.trim()) ||
      null
    );
  }
  return null;
};

const firstImage = post => {
  if (!post) return null;
  if (Array.isArray(post.images) && post.images.length > 0) {
    for (const f of post.images) {
      const u = pickUrl(f);
      if (u && !/^text-post-placeholder$/i.test(u)) return u;
    }
  }
  if (Array.isArray(post.listing_images) && post.listing_images.length > 0) {
    for (const f of post.listing_images) {
      const u = pickUrl(f) || pickUrl(f?.image_url);
      if (u) return u;
    }
  }
  return (
    pickUrl(post.main_image_url) ||
    pickUrl(post.mainImageUrl) ||
    pickUrl(post.image_url) ||
    pickUrl(post.cover_url) ||
    pickUrl(post.thumbnail_url) ||
    null
  );
};

const videoUrl = post => {
  if (!post) return null;
  const playback = resolveAdVideoUri(post);
  if (playback) return playback;
  if (post.video && typeof post.video === 'object') return pickUrl(post.video);
  return pickUrl(post.video) || pickUrl(post.video_url);
};

const postCaption = post => {
  if (!post) return '';
  const c =
    post.description ||
    post.caption ||
    post.title ||
    post.post_caption ||
    post.post_description ||
    '';
  return String(c || '').trim();
};

const SharePostSheet = ({
  visible,
  post,
  currentUser,
  onClose,
  onShareToConversation,
  onShareCounted,
  shareKind = 'post',
}) => {
  const isListingShare = shareKind === 'listing';
  const headerTitle = isListingShare ? 'שיתוף מודעה' : 'שיתוף פוסט';
  const previewKindLabel = isListingShare ? 'מודעה להעברה' : 'פוסט להעברה';
  const fallbackCaption = isListingShare ? 'מודעה' : 'פוסט';
  const sendFallback = isListingShare ? 'מודעה משותפת' : 'פוסט משותף';
  /** Preview chip is shaped like a feed page (single source: utils/postFrame). */
  const postAspect = usePostFrameAspect();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sendingToId, setSendingToId] = useState(null);
  const [query, setQuery] = useState('');
  const translateY = useRef(new Animated.Value(SHEET_HEIGHT)).current;
  const overlay = useRef(new Animated.Value(0)).current;

  const myEmail = useMemo(
    () =>
      currentUser?.email
        ? String(currentUser.email).trim().toLowerCase()
        : null,
    [currentUser?.email],
  );

  const fetchList = useCallback(async () => {
    if (!myEmail) {
      setConversations([]);
      return;
    }
    setLoading(true);
    try {
      const res = await getChatConversations(myEmail);
      const list = Array.isArray(res?.conversations) ? res.conversations : [];
      const mapped = list.map(c => {
        const peerSubTypeRaw =
          c.subscriptionType ?? c.subscription_type ?? null;
        const peerSubscriptionType =
          peerSubTypeRaw != null && String(peerSubTypeRaw).trim()
            ? String(peerSubTypeRaw).trim().toLowerCase()
            : null;
        return {
          id: c.otherUserEmail || c.id,
          otherUserEmail: c.otherUserEmail || null,
          isGroup: c.isGroup === true,
          name: c.name || 'משתמש',
          profileImageUrl:
            getUserProfileImageUrl(c) ||
            (c.groupImageUrl != null && String(c.groupImageUrl).trim()
              ? String(c.groupImageUrl).trim()
              : null) ||
            (c.group_image_url != null && String(c.group_image_url).trim()
              ? String(c.group_image_url).trim()
              : null) ||
            null,
          subscriptionType: peerSubscriptionType,
          subscription_type: peerSubscriptionType,
          preview: c.preview || '',
          time: c.time || '',
          lastMessageAt: c.lastMessageAt || null,
          listingId: c.listingId || null,
          listingCategoryLabel: c.listingCategoryLabel || null,
        };
      });
      setConversations(mapped);
    } catch (err) {
      console.warn('[SharePostSheet] fetch failed', err?.message || err);
      setConversations([]);
    } finally {
      setLoading(false);
    }
  }, [myEmail]);

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    fetchList();
    Animated.parallel([
      Animated.timing(overlay, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, fetchList, overlay, translateY]);

  const handleClose = useCallback(() => {
    Animated.parallel([
      Animated.timing(overlay, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: SHEET_HEIGHT,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (typeof onClose === 'function') onClose();
    });
  }, [onClose, overlay, translateY]);

  const handlePickConversation = async conv => {
    if (!conv || sendingToId) return;
    const imageUrl = firstImage(post);
    const caption = postCaption(post);
    const postId = listingIdForShare(post);
    const senderDisplay = {
      name:
        currentUser?.name ||
        currentUser?.contact_person_name ||
        currentUser?.business_name ||
        null,
      profileImageUrl: getUserProfileImageUrl(currentUser) || null,
    };
    const receiverDisplay = {
      name: conv.name || null,
      profileImageUrl: conv.profileImageUrl || null,
    };
    setSendingToId(conv.id);
    try {
      if (conv.isGroup) {
        await sendGroupChatMessage(
          conv.id,
          myEmail,
          sendFallback,
          imageUrl ? {type: 'image', url: imageUrl} : null,
          postId,
          true,
        );
      } else if (conv.otherUserEmail) {
        await sendChatMessage(
          myEmail,
          conv.otherUserEmail,
          sendFallback,
          receiverDisplay,
          senderDisplay,
          imageUrl ? {type: 'image', url: imageUrl} : null,
          postId,
          true,
        );
      }
      if (postId) {
        recordListingShare(postId, 1)
          .then(serverCount => {
            if (typeof onShareCounted === 'function') {
              onShareCounted(postId, serverCount);
            }
          })
          .catch(() => {});
      }
      if (typeof onShareToConversation === 'function') {
        onShareToConversation(conv, post);
      }
      handleClose();
    } catch (err) {
      console.warn('[SharePostSheet] send failed', err?.message || err);
      if (typeof alert !== 'undefined') {
        alert(err?.message || 'שליחת ההודעה נכשלה');
      }
    } finally {
      setSendingToId(null);
    }
  };

  const handleExternalShare = useCallback(
    async platformId => {
      try {
        await shareListingToPlatform({
          platformId,
          listingId: listingIdForShare(post),
          caption: postCaption(post),
          onShareCounted,
        });
      } catch (err) {
        console.warn('[SharePostSheet] external share failed', err?.message || err);
        Alert.alert('שיתוף', 'השיתוף נכשל. נסו שוב או העתיקו את הקישור.');
      }
    },
    [onShareCounted, post],
  );

  const q = (query || '').trim().toLowerCase();
  const filtered = q
    ? conversations.filter(
        c =>
          (c.name || '').toLowerCase().includes(q) ||
          (c.preview || '').toLowerCase().includes(q),
      )
    : conversations;

  const preview = firstImage(post);
  const caption = postCaption(post);

  const renderConversation = ({item}) => {
    const isSending = sendingToId === item.id;
    const disabled = !!sendingToId;
    const rowAvatarUrl = normalizeChatAvatarUrl(
      getUserProfileImageUrl(item) || item.profileImageUrl || null,
    );
    const rowUserRef = item.otherUserEmail || item.id || null;
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={disabled}
        style={[styles.row, disabled && !isSending && {opacity: 0.5}]}
        onPress={() => handlePickConversation(item)}>
        <View style={styles.avatarWrap}>
          <ChatListRowAvatar
            uri={rowAvatarUrl}
            debugKey={item.id ?? item.otherUserEmail ?? item.name}
            userRef={item.isGroup === true ? null : rowUserRef}
            subscriptionType={
              item.subscriptionType || item.subscription_type || null
            }
            forceGoldRing={item.isGroup === true}
            placeholderImage={
              item.isGroup === true
                ? CHAT_GROUP_AVATAR_PLACEHOLDER
                : CHAT_LIST_AVATAR_PLACEHOLDER
            }
            size={44}
          />
        </View>
        <View style={[styles.rowText, {alignItems: flexStart}]}>
          <Text style={[styles.rowName, {textAlign: 'left'}]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.preview ? (
            <Text
              style={[styles.rowPreview, {textAlign: 'left'}]}
              numberOfLines={1}>
              {item.preview}
            </Text>
          ) : null}
        </View>
        <LinearGradient
          colors={GOLD_GRADIENT}
          locations={GOLD_GRADIENT_LOCATIONS}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={styles.sendBadge}>
          {isSending ? (
            <ActivityIndicator size="small" color="#1E1D27" />
          ) : (
            <MaterialCommunityIcons name="send" size={16} color="#1E1D27" />
          )}
        </LinearGradient>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent>
      <View style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.overlay, {opacity: overlay}]}>
          <TouchableOpacity
            activeOpacity={1}
            onPress={handleClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View style={[styles.sheet, {transform: [{translateY}]}]}>
          <View style={styles.grabberWrap}>
            <View style={styles.grabber} />
          </View>

          <View style={styles.headerRow}>
            <Text style={styles.headerTitle}>{headerTitle}</Text>
          </View>

          <View style={styles.platformRow}>
            {EXTERNAL_SHARE_PLATFORMS.map(item => (
              <TouchableOpacity
                key={item.id}
                style={styles.platformBtn}
                onPress={() => handleExternalShare(item.id)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`שתף ב${item.label}`}>
                <ShareBrandIcon item={item} size={48} />
                <Text style={styles.platformLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.previewCard}>
            <View style={[styles.previewImageWrap, {aspectRatio: postAspect}]}>
              {post ? (
                <FeedPostPreviewMedia
                  listing={post}
                  posterUri={preview}
                  style={styles.previewImage}
                  showOpenHouseChrome={false}
                  showVideoPlayIcon={false}
                />
              ) : (
                <View
                  style={[styles.previewImage, {backgroundColor: '#373548'}]}
                />
              )}
            </View>
            <View style={[styles.previewTextWrap, {alignItems: flexStart}]}>
              <Text style={[styles.previewLabel, {textAlign: 'left'}]}>
                {previewKindLabel}
              </Text>
              <Text
                style={[styles.previewCaption, {textAlign: 'left'}]}
                numberOfLines={2}>
                {caption || fallbackCaption}
              </Text>
            </View>
          </View>

          <Text style={styles.chatSectionTitle}>שליחה בצ׳אט</Text>
          <View style={styles.searchRow}>
            <MaterialCommunityIcons
              name="magnify"
              size={18}
              color="rgba(255,255,255,0.6)"
            />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="חיפוש אנשי קשר"
              placeholderTextColor="rgba(255,255,255,0.45)"
              style={styles.searchInput}
              textAlign={'right'}
              writingDirection="rtl"
            />
          </View>

          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color="#F4AD39" />
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={[styles.emptyText, {textAlign: 'left'}]}>
                {q ? 'לא נמצאו תוצאות' : 'אין שיחות לשתף אליהן עדיין'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={item => String(item.id)}
              renderItem={renderConversation}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: SHEET_HEIGHT,
    backgroundColor: '#1E1D27',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: IOS_LOOK ? 28 : 16,
  },
  grabberWrap: {alignItems: 'center', paddingVertical: 6},
  grabber: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Rubik-Medium',
    textAlign: 'center',
  },
  platformRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  platformBtn: {
    alignItems: 'center',
    width: 58,
    gap: 6,
  },
  platformLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    fontFamily: 'Rubik-Regular',
    textAlign: 'center',
  },
  chatSectionTitle: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 13,
    fontFamily: 'Rubik-Medium',
    textAlign: 'left',
    writingDirection: 'rtl',
    marginBottom: 8,
  },
  previewCard: {
    flexDirection: 'row',
    backgroundColor: '#2B2A39',
    borderRadius: 12,
    padding: 12,
    gap: 12,
    alignItems: 'center',
    marginBottom: 14,
  },
  previewImageWrap: {
    height: 64,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#373548',
  },
  previewImage: {width: '100%', height: '100%'},
  previewTextWrap: {flex: 1},
  previewLabel: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 12,
    marginBottom: 2,
    writingDirection: 'rtl',
  },
  previewCaption: {
    color: '#fff',
    fontSize: 14,
    writingDirection: 'rtl',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#2B2A39',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: IOS_LOOK ? 10 : 6,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontSize: 14,
    paddingVertical: 4,
  },
  listContent: {
    paddingVertical: 8,
    paddingBottom: 24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  avatarWrap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {flex: 1},
  rowName: {
    color: '#fff',
    fontSize: 16,
    writingDirection: 'rtl',
  },
  rowPreview: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    marginTop: 2,
    writingDirection: 'rtl',
  },
  sendBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{scaleX: -1}],
  },
  loadingWrap: {paddingVertical: 32, alignItems: 'center'},
  emptyWrap: {paddingVertical: 32, alignItems: 'center'},
  emptyText: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 14,
    writingDirection: 'rtl',
  },
});

export default SharePostSheet;
