import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {track} from '../analytics/analytics';
import TopBar from '../components/TopBar';
import LeftRail, {FILTER_PANELS, slotKindIcon} from '../components/LeftRail';
import FilterPopup from '../components/FilterPopup';
import panelHomeIcon from '../assets/figma/filter-panel/home.svg';
import RightPanel from '../components/RightPanel';
import FeedCard from '../components/FeedCard';
import FeedArrows from '../components/FeedArrows';
import GridCard from '../components/GridCard';
import EmptyState from '../components/EmptyState';
import RecommendedPros from '../components/RecommendedPros';
import RecommendedProjects from '../components/RecommendedProjects';
import {DEFAULT_CATEGORY_ID} from '../feed/categories';
import {EMPTY_FEED_FILTERS, filterSlotsForCategory, isFilterValueActive} from '../feed/feedFilters';
import {RECOMMENDED_PROS_EVERY, useRecommendedPros} from '../feed/recommendedPros';
import {useFeaturedProjects} from '../feed/useHome';
import {sidebarFiltersForCategory} from '../feed/sidebarFilters';
import {isVideoAdListing, toFeedItem} from '../feed/listingRules';
import {useFeed} from '../feed/useFeed';
import {persistAdLike, syncLikedFromServer, toggleLiked, useLikedListings} from '../feed/likedListings';
import {useSession} from '../auth/session';
import RemoveLikedDialog from '../components/RemoveLikedDialog';
import {usePiAiSearch} from '../feed/usePiAiSearch';
import UserSearchPanel from '../components/UserSearchPanel';
import {useProfileNav} from '../profile/navigation';
import CreateAdSheet, {CREATE_SHEET_POST_ICON, CreateAdSheetDivider, CreateAdSheetRow} from '../publish/CreateAdSheet';
import {getUserBnbHostLock, shouldShowBnbCreateOption} from '../publish/lib/bnbHostLock';
import {
  canCreateOpenHousePost,
  canShowListingAdInCreateSheet,
  CREATE_SHEET_OPEN_HOUSE_ICON,
  getCreateSheetListingIcon,
  getListingSheetCopy,
  isBrokerLikeSubscriptionType,
  isCompanySubscriptionType,
  mobileAsset,
  OPEN_HOUSE_POST_DESCRIPTION,
  subscriptionTypes,
} from '../publish/lib/publishRules';
import styles from './FeedScreen.module.css';

/** Matches the feed column's padding-top, so a card snaps under the top inset. */
const SCROLL_PAD = 24;

export default function FeedScreen({
  initialCategory = DEFAULT_CATEGORY_ID,
  initialPanel = null,
  initialListingId = null,
  onHome,
  onMenu,
  onGuestRegister,
  onOpenAdsForm,
  onOpenPostEditor,
  onOpenEditPublish,
}) {
  const {currentUser} = useSession();
  const [category, setCategory] = useState(initialCategory);
  const [sidebarFilterId, setSidebarFilterId] = useState(null);
  const [purposes, setPurposes] = useState({rent: true, sale: true});
  const [query, setQuery] = useState('');
  const [piSearchOpen, setPiSearchOpen] = useState(false);
  /** Hashtag search → only that tag's posts: {tag, query, items}, the clicked post first. */
  const [tagFeed, setTagFeed] = useState(null);
  /** Tag whose results the search panel opens on (back from its posts). */
  const [searchTag, setSearchTag] = useState(null);
  const [feedFilters, setFeedFilters] = useState(EMPTY_FEED_FILTERS);
  const [searchQuery, setSearchQuery] = useState(null);
  const [openPanel, setOpenPanel] = useState(initialPanel);
  const [viewMode, setViewMode] = useState('feed');
  const likedView = viewMode === 'liked';
  const gridView = !tagFeed && (viewMode === 'grid' || likedView);
  const liked = useLikedListings();
  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [pendingUnlike, setPendingUnlike] = useState(null);
  const cancelUnlike = useCallback(() => setPendingUnlike(null), []);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef(null);
  const {active: screenActive} = useProfileNav();

  // Favorites badge: on show (and back from favorites), take the count from the server.
  useEffect(() => {
    if (!screenActive || currentUser?.id == null) return;
    syncLikedFromServer(String(currentUser.id));
  }, [screenActive, currentUser?.id]);

  const videoOnly = viewMode === 'video';
  const feed = useFeed({category, sidebarFilterId, purposes, feedFilters, videoOnly});
  const search = usePiAiSearch(searchQuery);
  const searchItems = useMemo(
    () => (videoOnly ? search.rows.filter(isVideoAdListing) : search.rows).map(toFeedItem),
    [search.rows, videoOnly],
  );
  const searching = search.status !== 'idle';
  const items = tagFeed ? tagFeed.items : searching ? searchItems : feed.items;

  const slots = filterSlotsForCategory(category, feedFilters);
  const panelSheets = {
    city: {kind: 'city', filterKey: 'city', label: 'עיר'},
    home: slots.home,
    rooms: slots.rooms,
    price: {kind: 'price', filterKey: 'price', label: 'מחיר'},
  };
  const activePanels = Object.fromEntries(
    Object.entries(panelSheets).map(([id, s]) => [id, isFilterValueActive(feedFilters[s.filterKey])]),
  );
  const openSheet = openPanel === 'search' ? {kind: 'search'} : openPanel ? panelSheets[openPanel] : null;
  const [awaitingSearch, setAwaitingSearch] = useState(null);
  const closePanel = useCallback(() => {
    setOpenPanel(null);
    setAwaitingSearch(null);
  }, []);

  useEffect(() => {
    if (awaitingSearch != null && search.query === awaitingSearch && search.status !== 'loading') {
      closePanel();
    }
  }, [awaitingSearch, search.query, search.status, closePanel]);
  const togglePanel = id => {
    setAwaitingSearch(null);
    setOpenPanel(prev => (prev === id ? null : id));
  };
  const filters = sidebarFiltersForCategory(category);
  const {pros, brokers} = useRecommendedPros();
  const featuredProjects = useFeaturedProjects();
  const projects = useMemo(() => featuredProjects.filter(p => !p.isPi).slice(0, 5), [featuredProjects]);

  const entries = useMemo(() => {
    const out = [];
    let slot = 0;
    items.forEach((item, i) => {
      out.push({key: item.id, item});
      if (tagFeed || searching || videoOnly || (i + 1) % RECOMMENDED_PROS_EVERY !== 0) return;
      const rotation = [
        pros.length ? {key: `pros-${i}`, pros, title: 'בעלי מקצוע מומלצים'} : null,
        projects.length ? {key: `projects-${i}`, projects} : null,
        brokers.length ? {key: `brokers-${i}`, pros: brokers, title: 'תיווך מומלץ'} : null,
      ].filter(Boolean);
      if (rotation.length) out.push(rotation[slot % rotation.length]);
      slot += 1;
    });
    return out;
  }, [items, pros, brokers, projects, searching, videoOnly, tagFeed]);

  const selectCategory = useCallback(id => {
    setTagFeed(null);
    setCategory(id);
    setSidebarFilterId(null);
    setFeedFilters(EMPTY_FEED_FILTERS);
    setSearchQuery(null);
    setOpenPanel(null);
    const n = id != null && String(id).trim() !== '' ? parseInt(String(id).trim(), 10) : NaN;
    if (n === 3 || n === 5) setPurposes({rent: true, sale: true});
  }, []);

  const togglePurpose = useCallback(key => {
    setPurposes(prev => {
      const next = {...prev, [key]: !prev[key]};
      return next.rent || next.sale ? next : prev;
    });
  }, []);

  // Any other choice of what to see leaves the hashtag's posts.
  useEffect(() => {
    setTagFeed(null);
  }, [category, sidebarFilterId, purposes, feedFilters, searchQuery]);

  useEffect(() => {
    listRef.current?.scrollTo({top: 0});
    setActiveIndex(0);
  }, [category, sidebarFilterId, purposes, feedFilters, searchQuery, videoOnly, tagFeed]);

  const scrollToIndex = useCallback(
    index => {
      const root = listRef.current;
      if (!root) return;
      const clamped = Math.max(0, Math.min(entries.length - 1, index));
      const card = root.querySelectorAll(':scope > article')[clamped];
      if (!card) return;
      root.scrollTo({top: Math.max(0, card.offsetTop - SCROLL_PAD), behavior: 'smooth'});
    },
    [entries.length],
  );

  useEffect(() => {
    if (initialListingId == null || feed.status !== 'ready' || gridView || tagFeed) return;
    const index = entries.findIndex(entry => entry.item && String(entry.item.id) === String(initialListingId));
    if (index >= 0) scrollToIndex(index);
  }, [initialListingId, feed.status, gridView, tagFeed, entries, scrollToIndex]);

  const gridItems = useMemo(
    () => items.filter(item => !item.isPost && (!likedView || liked.ids.has(String(item.id)))),
    [items, likedView, liked.ids],
  );

  useEffect(() => {
    if (gridView || !screenActive) return undefined;
    const onKey = e => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, scrollToIndex, gridView, screenActive]);

  const categoryNum = useMemo(() => {
    const n = category != null && String(category).trim() !== '' ? parseInt(String(category).trim(), 10) : NaN;
    return Number.isFinite(n) ? n : NaN;
  }, [category]);
  const isGuest = !currentUser;
  const isBnbCategory = categoryNum === 5;
  const isPartnersCategory = categoryNum === 3;
  /** BnB + שותפים: no sale/rent purpose (same as mobile CityFilter hidePurpose). */
  const showPurposeFilters = !isBnbCategory && !isPartnersCategory;
  const subscriptionType = String(currentUser?.subscription_type || '').toLowerCase();
  const showListingInSheet = isGuest
    ? isBnbCategory
    : canShowListingAdInCreateSheet(currentUser?.subscription_type, categoryNum);
  const showOpenHouseInSheet = canCreateOpenHousePost(currentUser, categoryNum);
  const listingSheetCopy = useMemo(
    () => getListingSheetCopy(category, currentUser?.subscription_type),
    [category, currentUser?.subscription_type],
  );

  const handlePublishButtonPress = useCallback(() => {
    if ((isGuest && isBnbCategory) || subscriptionType === subscriptionTypes.professional || subscriptionType === subscriptionTypes.user) {
      setShowCreateSheet(true);
      return;
    }
    if (isGuest) {
      onGuestRegister?.(null);
      return;
    }
    onOpenEditPublish?.(category);
  }, [category, isBnbCategory, isGuest, onGuestRegister, onOpenEditPublish, subscriptionType]);

  const closeSheetAndOpenListing = useCallback(
    opts => {
      setShowCreateSheet(false);
      if (isGuest && isBnbCategory) {
        onGuestRegister?.({
          type: 'bnbAd',
          bnbHostType: opts?.bnbHostType === 'business' ? 'business' : 'private',
        });
        return;
      }
      const lockedHost = getUserBnbHostLock(currentUser);
      const next = lockedHost ? {...(opts || {}), bnbHostType: lockedHost} : opts;
      const isCompanyOrBroker =
        subscriptionType === subscriptionTypes.company ||
        subscriptionType === subscriptionTypes.business ||
        isBrokerLikeSubscriptionType(subscriptionType);
      if (isCompanyOrBroker) onOpenEditPublish?.(category, next);
      else onOpenAdsForm?.(category, next);
    },
    [category, currentUser, isBnbCategory, isGuest, onGuestRegister, onOpenAdsForm, onOpenEditPublish, subscriptionType],
  );

  const closeSheetAndOpenPost = useCallback(
    (opts = {}) => {
      setShowCreateSheet(false);
      if (isGuest) {
        if (isBnbCategory) onGuestRegister?.({type: 'post', openHouse: opts.openHouse === true, category});
        else onGuestRegister?.(null);
        return;
      }
      onOpenPostEditor?.({category, openHouse: opts.openHouse === true});
    },
    [category, isBnbCategory, isGuest, onGuestRegister, onOpenPostEditor],
  );

  useEffect(() => {
    if (!showCreateSheet) return undefined;
    const onKey = e => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setShowCreateSheet(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showCreateSheet]);

  const onScroll = e => {
    const root = e.currentTarget;
    const cards = root.querySelectorAll(':scope > article');
    const y = root.scrollTop + SCROLL_PAD;
    let index = 0;
    cards.forEach((card, i) => {
      if (card.offsetTop <= y + card.offsetHeight * 0.35) index = i;
    });
    setActiveIndex(prev => (prev === index ? prev : index));
  };

  const selectViewMode = mode => {
    setTagFeed(null);
    if (mode === 'liked') {
      setViewMode(prev => (prev === 'liked' ? 'feed' : 'liked'));
      return;
    }
    setViewMode(mode);
  };

  const openTagPost = (listing, {tag, posts}) => {
    const start = Math.max(0, posts.findIndex(p => String(p.id) === String(listing?.id)));
    setTagFeed({tag, query, items: [...posts.slice(start), ...posts.slice(0, start)].map(toFeedItem)});
    setPiSearchOpen(false);
    setSearchTag(null);
    setQuery('');
  };

  const closePiSearch = () => {
    setPiSearchOpen(false);
    setSearchTag(null);
    setQuery('');
  };

  /** "נקה": drops the search and also the hashtag feed that was opened from it. */
  const clearPiSearch = () => {
    closePiSearch();
    setTagFeed(null);
  };

  const backToTagResults = () => {
    setQuery(tagFeed.query);
    setSearchTag(tagFeed.tag);
    setPiSearchOpen(true);
  };

  const statusMessage = count => {
    if (tagFeed) return null;
    if (searching) return search.message && <p className={styles.message}>{search.message}</p>;
    if (feed.status === 'loading' && count === 0) return <p className={styles.message}>טוען מודעות...</p>;
    if (feed.status === 'error') return <p className={styles.message}>{feed.error}</p>;
    return null;
  };

  return (
    <div className={styles.screen}>
      <TopBar selectedCategory={category} onSelectCategory={selectCategory} onHome={onHome} onMenu={onMenu} />

      {!tagFeed && !searching && feed.status === 'ready' && (gridView ? gridItems : items).length === 0 && (
        <div className={styles.emptyState}>
          <EmptyState mode={viewMode} />
        </div>
      )}

      {gridView ? (
        <div className={styles.gridColumn}>
          {statusMessage(gridItems.length)}
          <div className={styles.grid}>
            {gridItems.map(item => (
              <GridCard key={item.id} item={item} onRequestUnlike={likedView ? setPendingUnlike : undefined} />
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className={styles.feedColumn} ref={listRef} onScroll={onScroll}>
            {statusMessage(items.length)}
            {entries.map((entry, i) =>
              entry.projects ? (
                <RecommendedProjects key={entry.key} projects={entry.projects} active={screenActive && i === activeIndex} />
              ) : entry.pros ? (
                <RecommendedPros
                  key={entry.key}
                  pros={entry.pros}
                  title={entry.title}
                  active={screenActive && i === activeIndex}
                />
              ) : (
                <FeedCard key={entry.key} item={entry.item} active={screenActive && i === activeIndex} />
              ),
            )}
          </div>

          <div className={styles.arrows}>
            <FeedArrows
              canPrev={activeIndex > 0}
              canNext={activeIndex < entries.length - 1}
              onPrev={() => scrollToIndex(activeIndex - 1)}
              onNext={() => scrollToIndex(activeIndex + 1)}
            />
          </div>

          {tagFeed ? (
            <button type="button" className={styles.tagBack} onClick={backToTagResults}>
              <span>חזרה לתוצאות</span>
              <strong dir="auto">#{tagFeed.tag}</strong>
            </button>
          ) : null}
        </>
      )}

      <div className={styles.leftRail}>
        <LeftRail
          viewMode={viewMode}
          onViewMode={selectViewMode}
          unseenLikedCount={currentUser ? liked.ids.size : 0}
          purposes={purposes}
          onTogglePurpose={togglePurpose}
          showPurposeFilters={showPurposeFilters}
          onSearch={() => togglePanel('search')}
          searchActive={Boolean(searchQuery)}
          onOpenFilter={togglePanel}
          panelLabels={{home: slots.home.label, rooms: slots.rooms.label}}
          panelKinds={{home: slots.home.kind, rooms: slots.rooms.kind}}
          activePanels={activePanels}
          openPanel={openPanel}
          onPublish={handlePublishButtonPress}
        />
      </div>

      {openSheet && (
        <FilterPopup
          key={`${openPanel}-${openSheet.kind}`}
          kind={openSheet.kind}
          title={openSheet.label}
          icon={
            slotKindIcon(slots[openPanel]?.kind) ||
            (openPanel === 'home' ? panelHomeIcon : FILTER_PANELS.find(p => p.id === openPanel)?.icon)
          }
          iconMask={Boolean(slotKindIcon(slots[openPanel]?.kind))}
          category={category}
          value={openSheet.kind === 'search' ? searchQuery : feedFilters[openSheet.filterKey]}
          onSave={value => {
            if (openSheet.kind === 'search') {
              setSearchQuery(value);
              setAwaitingSearch(value ? String(value).trim() : null);
            } else {
              setFeedFilters(prev => ({...prev, [openSheet.filterKey]: value}));
              if (isFilterValueActive(value)) {
                track('property_search', {method: 'filter', filter: openSheet.filterKey, category: Number(category)});
              }
            }
          }}
          onClose={closePanel}
          keepOpenOnSave={openSheet.kind === 'search'}
          loading={openSheet.kind === 'search' && awaitingSearch != null}
          loadingMessage={search.status === 'loading' ? search.message : ''}
        />
      )}

      {pendingUnlike != null && (
        <RemoveLikedDialog
          onCancel={cancelUnlike}
          onConfirm={() => {
            const id = pendingUnlike;
            const userId = currentUser?.id || currentUser?.subscription_id;
            setPendingUnlike(null);
            if (!userId) {
              toggleLiked(id);
              return;
            }
            persistAdLike(id, userId).catch(err => window.alert(err?.message || 'לא ניתן לעדכן מועדפים'));
          }}
        />
      )}

      {showCreateSheet ? (
        <CreateAdSheet onClose={() => setShowCreateSheet(false)}>
          {showListingInSheet &&
            (isBnbCategory ? (
              <>
                {!isCompanySubscriptionType(currentUser?.subscription_type) && shouldShowBnbCreateOption(currentUser, 'private') ? (
                  <>
                    <CreateAdSheetRow
                      title="פרסם כפרטי"
                      subtitle="פרסם חדר או אתר נופש פרטי"
                      iconSource={mobileAsset('ad-uplaud/bnb-private.png')}
                      onPress={() => closeSheetAndOpenListing({bnbHostType: 'private'})}
                    />
                    {shouldShowBnbCreateOption(currentUser, 'business') ? <CreateAdSheetDivider /> : null}
                  </>
                ) : null}
                {shouldShowBnbCreateOption(currentUser, 'business') ? (
                  <CreateAdSheetRow
                    title="פרסם כעסק"
                    subtitle="פרסם חדר או אתר נופש עסקי"
                    iconSource={mobileAsset('ad-uplaud/bnb-bussiness.png')}
                    onPress={() => closeSheetAndOpenListing({bnbHostType: 'business'})}
                  />
                ) : null}
              </>
            ) : (
              <CreateAdSheetRow
                title={listingSheetCopy.title}
                subtitle={listingSheetCopy.subtitle}
                iconSource={getCreateSheetListingIcon(category, currentUser?.subscription_type)}
                onPress={() => closeSheetAndOpenListing()}
              />
            ))}
          {showListingInSheet ? <CreateAdSheetDivider /> : null}
          {showOpenHouseInSheet ? (
            <>
              <CreateAdSheetRow
                title={OPEN_HOUSE_POST_DESCRIPTION}
                subtitle="פרסמו אירוע בית פתוח לקהילה"
                iconSource={CREATE_SHEET_OPEN_HOUSE_ICON}
                onPress={() => closeSheetAndOpenPost({openHouse: true})}
              />
              <CreateAdSheetDivider />
            </>
          ) : null}
          <CreateAdSheetRow
            title="פוסט"
            subtitle="שתף מידע או עדכון עם הקהילה"
            iconSource={CREATE_SHEET_POST_ICON}
            onPress={() => closeSheetAndOpenPost()}
          />
        </CreateAdSheet>
      ) : null}

      <div className={styles.rightPanel}>
        <RightPanel
          filters={filters}
          selectedFilterId={sidebarFilterId}
          onSelectFilter={setSidebarFilterId}
          query={query}
          onQueryChange={value => {
            setQuery(value);
            if (String(value).trim()) setPiSearchOpen(true);
          }}
          onSubmitQuery={() => {}}>
        </RightPanel>
      </div>

      {piSearchOpen ? (
        <UserSearchPanel
          embedded
          query={query}
          onQueryChange={setQuery}
          initialTag={searchTag}
          onClose={closePiSearch}
          onClear={clearPiSearch}
          currentUser={currentUser}
          onOpenPost={openTagPost}
        />
      ) : null}
    </div>
  );
}
