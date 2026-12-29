import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Compass,
  Home,
  LogOut,
  Menu,
  Play,
  Search,
  ThumbsUp,
  Upload,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import logoIconUrl from './assets/images/tubeplay_logo_icon_1798560195217.jpg';
import heroStudioUrl from './assets/images/tubeplay_banner_hero_1798560195338.jpg';
import { auth, googleProvider } from './lib/firebase';
import {
  ensurePrivateUserInfo,
  fetchChannel,
  fetchUserLikedVideos,
  fetchUserSubscriptions,
  fetchVideoById,
  fetchVideos,
} from './lib/tubeApi';
import {
  VIDEO_CATEGORIES,
  isSafeDisplayUrl,
  type ChannelDoc,
  type LikedVideoRefDoc,
  type SubscriptionDoc,
  type VideoCategory,
  type VideoDoc,
} from './lib/types';
import { VideoCard } from './components/VideoCard';
import { WatchView } from './components/WatchView';
import { ChannelView } from './components/ChannelView';
import { AuthChannelModal } from './components/AuthChannelModal';
import { UploadModal } from './components/UploadModal';

type ViewMode = 'home' | 'explore' | 'subscriptions' | 'liked' | 'watch' | 'channel';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [myChannel, setMyChannel] = useState<ChannelDoc | null>(null);
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [editingChannel, setEditingChannel] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [view, setView] = useState<ViewMode>('home');
  const [activeCategory, setActiveCategory] = useState<VideoCategory | 'all'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [videos, setVideos] = useState<VideoDoc[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [activeVideo, setActiveVideo] = useState<VideoDoc | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const [subscriptions, setSubscriptions] = useState<SubscriptionDoc[]>([]);
  const [likedRefs, setLikedRefs] = useState<LikedVideoRefDoc[]>([]);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await ensurePrivateUserInfo(nextUser.uid, nextUser.email || '');
          const ch = await fetchChannel(nextUser.uid);
          setMyChannel(ch);
          if (!ch) {
            setShowCreateChannel(true);
          }
          const [subs, likes] = await Promise.all([
            fetchUserSubscriptions(nextUser.uid),
            fetchUserLikedVideos(nextUser.uid),
          ]);
          setSubscriptions(subs);
          setLikedRefs(likes);
        } catch {
          // Handled inside tubeApi logger
        }
      } else {
        setMyChannel(null);
        setSubscriptions([]);
        setLikedRefs([]);
        setShowCreateChannel(false);
      }
    });
    return unsub;
  }, []);

  const reloadVideos = useCallback(async () => {
    setLoadingVideos(true);
    try {
      const list = await fetchVideos({ max: 60 });
      setVideos(list);
    } catch {
      showToast('Errore caricamento video dal server.');
    } finally {
      setLoadingVideos(false);
    }
  }, [showToast]);

  const reloadSubscriptions = useCallback(async () => {
    if (!user) return;
    try {
      setSubscriptions(await fetchUserSubscriptions(user.uid));
    } catch {
      // ignore
    }
  }, [user]);

  const reloadLikes = useCallback(async () => {
    if (!user) return;
    try {
      setLikedRefs(await fetchUserLikedVideos(user.uid));
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    reloadVideos();
  }, [reloadVideos]);

  // Support deep link ?v=<videoId>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const vid = params.get('v');
    if (vid) {
      fetchVideoById(vid)
        .then((found) => {
          if (found) {
            setActiveVideo(found);
            setView('watch');
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Accesso Google non riuscito. Riprova.');
      }
    }
  };

  const handleSignOut = async () => {
    setAccountMenuOpen(false);
    await signOut(auth);
    showToast('Sei uscito dall’account.');
    if (view === 'subscriptions' || view === 'liked') {
      setView('home');
    }
  };

  const handleOpenUpload = () => {
    if (!user) {
      handleSignIn();
      return;
    }
    if (!myChannel) {
      setShowCreateChannel(true);
      return;
    }
    setShowUpload(true);
  };

  const handleOpenVideo = (video: VideoDoc) => {
    setActiveVideo(video);
    setView('watch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const url = new URL(window.location.href);
    url.searchParams.set('v', video.id);
    window.history.replaceState({}, '', url.toString());
  };

  const handleOpenChannel = (channelId: string) => {
    setActiveChannelId(channelId);
    setView('channel');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const url = new URL(window.location.href);
    url.searchParams.delete('v');
    window.history.replaceState({}, '', url.toString());
  };

  const goHome = (nextView: ViewMode = 'home') => {
    setView(nextView);
    if (nextView === 'home') {
      setActiveCategory('all');
      setSearchInput('');
      setSearchQuery('');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const url = new URL(window.location.href);
    url.searchParams.delete('v');
    window.history.replaceState({}, '', url.toString());
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
    setView('home');
  };

  const subIds = useMemo(() => new Set(subscriptions.map((s) => s.channelId)), [subscriptions]);
  const likedIds = useMemo(() => new Set(likedRefs.map((l) => l.videoId)), [likedRefs]);

  const filteredVideos = useMemo(() => {
    let list = [...videos];
    if (view === 'explore') {
      list.sort((a, b) => b.viewCount + b.likeCount * 2 - (a.viewCount + a.likeCount * 2));
    } else if (view === 'subscriptions') {
      list = list.filter((v) => subIds.has(v.channelId));
    } else if (view === 'liked') {
      list = list.filter((v) => likedIds.has(v.id));
    }

    if (activeCategory !== 'all' && (view === 'home' || view === 'explore')) {
      list = list.filter((v) => v.category === activeCategory);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.channelName.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q)
      );
    }

    return list;
  }, [videos, view, activeCategory, searchQuery, subIds, likedIds]);

  const relatedVideos = useMemo(() => {
    if (!activeVideo) return [];
    return videos.filter((v) => v.id !== activeVideo.id).slice(0, 14);
  }, [videos, activeVideo]);

  const sectionHeading = useMemo(() => {
    if (searchQuery) return `Risultati per “${searchQuery}”`;
    if (view === 'explore') return 'Video popolari';
    if (view === 'subscriptions') return 'Iscrizioni';
    if (view === 'liked') return 'Video piaciuti';
    return 'Video recenti';
  }, [view, searchQuery]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0f0f10] text-zinc-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/8 bg-[#0f0f10]/95 px-3 backdrop-blur-md sm:gap-6 sm:px-5">
        {/* Left: menu toggle + Brand */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Apri o chiudi menu"
            className="hidden h-10 w-10 cursor-pointer items-center justify-center rounded-full text-zinc-200 hover:bg-white/10 lg:flex"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => goHome('home')}
            className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap shrink-0"
          >
            <img
              src={logoIconUrl}
              alt="TubePlay"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover"
            />
            <span className="font-display text-xl font-extrabold tracking-tight text-white">
              TubePlay
            </span>
          </button>
        </div>

        {/* Center: Search */}
        <form
          onSubmit={handleSearchSubmit}
          className="flex min-w-0 flex-1 items-center max-w-xl"
        >
          <div className="flex w-full items-center overflow-hidden rounded-full border border-white/12 bg-[#18181b] focus-within:border-white/35">
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (!e.target.value) setSearchQuery('');
              }}
              placeholder="Cerca video o canali..."
              className="min-w-0 flex-1 bg-transparent px-4 py-2 text-sm text-white placeholder-zinc-500 outline-none"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Pulisci ricerca"
                onClick={() => {
                  setSearchInput('');
                  setSearchQuery('');
                }}
                className="flex h-8 w-8 cursor-pointer items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              aria-label="Cerca"
              className="flex h-10 w-12 shrink-0 cursor-pointer items-center justify-center border-l border-white/10 bg-zinc-800/80 text-zinc-200 hover:bg-zinc-700"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>

        {/* Right: Upload + Auth */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleOpenUpload}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#ff2a42] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#e11d36] whitespace-nowrap sm:px-4 sm:text-sm"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Carica</span>
          </button>

          {!authReady ? (
            <div className="h-9 w-9 animate-pulse rounded-full bg-zinc-800" />
          ) : user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-label="Menu account"
                className="flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/15 bg-zinc-800 text-sm font-bold text-white"
              >
                {myChannel && isSafeDisplayUrl(myChannel.avatarUrl) ? (
                  <img
                    src={myChannel.avatarUrl}
                    alt={myChannel.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (myChannel?.name || user.displayName || 'T').slice(0, 1).toUpperCase()
                )}
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-white/12 bg-[#18181b] py-1.5 shadow-2xl">
                  <div className="border-b border-white/10 px-4 py-2.5">
                    <div className="truncate text-sm font-bold text-white">
                      {myChannel?.name || user.displayName || 'Utente TubePlay'}
                    </div>
                    {myChannel && (
                      <div className="truncate font-mono-num text-xs text-zinc-400">
                        @{myChannel.handle}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      if (myChannel) handleOpenChannel(myChannel.id);
                      else setShowCreateChannel(true);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-sm text-zinc-200 hover:bg-white/10"
                  >
                    <UserIcon className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                    {myChannel ? 'Il mio canale' : 'Crea canale'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      handleOpenUpload();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-sm text-zinc-200 hover:bg-white/10"
                  >
                    <Upload className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                    Carica video
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex w-full cursor-pointer items-center gap-2.5 border-t border-white/10 px-4 py-2.5 text-left text-sm text-red-300 hover:bg-red-500/10"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Esci
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/20 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/10 whitespace-nowrap sm:text-sm"
            >
              <UserIcon className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Accedi</span>
            </button>
          )}
        </div>
      </header>

      {/* Main layout */}
      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        {view !== 'watch' && (
          <aside
            className={`hidden shrink-0 border-r border-white/8 bg-[#0f0f10] lg:flex lg:flex-col ${
              sidebarOpen ? 'w-60 px-3 py-4' : 'w-20 items-center px-2 py-4'
            }`}
          >
            <nav className="w-full space-y-1">
              {[
                { id: 'home' as const, label: 'Home', icon: Home },
                { id: 'explore' as const, label: 'Popolari', icon: Compass },
                { id: 'subscriptions' as const, label: 'Iscrizioni', icon: Users },
                { id: 'liked' as const, label: 'Piaciuti', icon: ThumbsUp },
              ].map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if ((item.id === 'subscriptions' || item.id === 'liked') && !user) {
                        handleSignIn();
                        return;
                      }
                      goHome(item.id);
                    }}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      sidebarOpen ? 'justify-start' : 'justify-center'
                    } ${
                      active
                        ? 'bg-white/10 font-semibold text-white'
                        : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 shrink-0 ${active ? 'text-[#ff2a42]' : ''}`}
                      aria-hidden="true"
                    />
                    {sidebarOpen && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    handleSignIn();
                    return;
                  }
                  if (myChannel) handleOpenChannel(myChannel.id);
                  else setShowCreateChannel(true);
                }}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  sidebarOpen ? 'justify-start' : 'justify-center'
                } ${
                  view === 'channel' && activeChannelId === user?.uid
                    ? 'bg-white/10 font-semibold text-white'
                    : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <UserIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {sidebarOpen && <span className="truncate">Il mio canale</span>}
              </button>
            </nav>

            {/* Subscribed channels list */}
            {sidebarOpen && user && subscriptions.length > 0 && (
              <div className="mt-6 border-t border-white/10 pt-4">
                <div className="px-3 pb-2 text-xs font-bold text-zinc-400">Iscrizioni</div>
                <div className="space-y-1">
                  {subscriptions.map((sub) => (
                    <button
                      key={sub.channelId}
                      type="button"
                      onClick={() => handleOpenChannel(sub.channelId)}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-zinc-300 hover:bg-white/5 hover:text-white"
                    >
                      <span className="h-6 w-6 shrink-0 overflow-hidden rounded-full bg-zinc-800 text-[11px] font-bold text-white">
                        {isSafeDisplayUrl(sub.channelAvatar) ? (
                          <img
                            src={sub.channelAvatar}
                            alt={sub.channelName}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center">
                            {sub.channelName.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                      </span>
                      <span className="truncate">{sub.channelName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Main content viewport */}
        <main className="min-w-0 flex-1 pb-20 lg:pb-10">
          {view === 'watch' && activeVideo ? (
            <WatchView
              video={activeVideo}
              relatedVideos={relatedVideos}
              currentUserId={user?.uid || null}
              currentChannel={myChannel}
              onOpenVideo={handleOpenVideo}
              onOpenChannel={handleOpenChannel}
              onRequireSignIn={handleSignIn}
              onDeletedVideo={(deletedId) => {
                setVideos((prev) => prev.filter((v) => v.id !== deletedId));
                setActiveVideo(null);
                goHome('home');
              }}
              onSubscriptionChanged={reloadSubscriptions}
              onLikeChanged={reloadLikes}
              onToast={showToast}
            />
          ) : view === 'channel' && activeChannelId ? (
            <ChannelView
              channelId={activeChannelId}
              currentUserId={user?.uid || null}
              onOpenVideo={handleOpenVideo}
              onOpenChannel={handleOpenChannel}
              onEditChannel={() => setEditingChannel(true)}
              onOpenUpload={handleOpenUpload}
              onRequireSignIn={handleSignIn}
              onSubscriptionChanged={reloadSubscriptions}
              onToast={showToast}
            />
          ) : (
            <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
              {/* Interactive category filter bar */}
              {(view === 'home' || view === 'explore') && (
                <div className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1">
                  <button
                    type="button"
                    onClick={() => setActiveCategory('all')}
                    className={`shrink-0 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeCategory === 'all'
                        ? 'bg-white text-zinc-950'
                        : 'bg-[#1f1f23] text-zinc-200 hover:bg-[#2a2a30]'
                    }`}
                  >
                    Tutti
                  </button>
                  {VIDEO_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className={`shrink-0 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        activeCategory === cat.id
                          ? 'bg-white text-zinc-950'
                          : 'bg-[#1f1f23] text-zinc-200 hover:bg-[#2a2a30]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              )}

              <h1 className="mb-4 font-display text-lg font-bold text-white">{sectionHeading}</h1>

              {loadingVideos ? (
                <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="space-y-3">
                      <div className="aspect-video animate-pulse rounded-xl bg-zinc-900" />
                      <div className="flex gap-3">
                        <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-zinc-900" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-900" />
                          <div className="h-3 w-2/5 animate-pulse rounded bg-zinc-900" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredVideos.length === 0 ? (
                view === 'home' && !searchQuery && activeCategory === 'all' ? (
                  <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#18181b]">
                    <div className="grid items-stretch lg:grid-cols-2">
                      <div className="flex flex-col justify-center p-8 sm:p-10">
                        <h2 className="font-display text-2xl leading-tight font-extrabold text-white sm:text-3xl">
                          Crea il tuo canale e pubblica il primo video su TubePlay
                        </h2>
                        <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-300">
                          Carica video MP4, WebM o MOV dal computer o dal telefono, scegli la
                          copertina, ricevi like, commenti e nuovi iscritti visibili a tutti in
                          tempo reale.
                        </p>
                        <div className="mt-6 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={handleOpenUpload}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#ff2a42] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#e11d36]"
                          >
                            <Upload className="h-4 w-4" aria-hidden="true" />
                            Carica il primo video
                          </button>
                          {!user && (
                            <button
                              type="button"
                              onClick={handleSignIn}
                              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
                            >
                              Accedi con Google
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="relative min-h-[220px]">
                        <img
                          src={heroStudioUrl}
                          alt="Studio video TubePlay"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#18181b]/60 via-transparent to-transparent lg:block hidden" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/10 bg-[#18181b] px-6 py-14 text-center">
                    <Play className="mx-auto h-8 w-8 text-zinc-600" aria-hidden="true" />
                    <p className="mt-3 text-sm font-semibold text-zinc-200">
                      {view === 'subscriptions'
                        ? 'Non segui ancora nessun canale con video pubblicati.'
                        : view === 'liked'
                          ? 'Non hai ancora messo like a nessun video.'
                          : 'Nessun video trovato per questa ricerca o categoria.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => goHome('home')}
                      className="mt-4 cursor-pointer rounded-full bg-white px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
                    >
                      Torna alla Home
                    </button>
                  </div>
                )
              ) : (
                <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredVideos.map((video) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      onOpenVideo={handleOpenVideo}
                      onOpenChannel={handleOpenChannel}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Navigazione mobile"
        className="fixed right-0 bottom-0 left-0 z-30 flex items-center justify-around border-t border-white/10 bg-[#0f0f10]/95 px-2 py-1.5 backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => goHome('home')}
          className={`flex cursor-pointer flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            view === 'home' ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <Home className="h-5 w-5" aria-hidden="true" />
          Home
        </button>
        <button
          type="button"
          onClick={() => {
            if (!user) handleSignIn();
            else goHome('subscriptions');
          }}
          className={`flex cursor-pointer flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            view === 'subscriptions' ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <Users className="h-5 w-5" aria-hidden="true" />
          Iscrizioni
        </button>
        <button
          type="button"
          onClick={handleOpenUpload}
          aria-label="Carica video"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#ff2a42] text-white"
        >
          <Upload className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!user) handleSignIn();
            else goHome('liked');
          }}
          className={`flex cursor-pointer flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            view === 'liked' ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <ThumbsUp className="h-5 w-5" aria-hidden="true" />
          Piaciuti
        </button>
        <button
          type="button"
          onClick={() => {
            if (!user) handleSignIn();
            else if (myChannel) handleOpenChannel(myChannel.id);
            else setShowCreateChannel(true);
          }}
          className={`flex cursor-pointer flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
            view === 'channel' ? 'text-white' : 'text-zinc-400'
          }`}
        >
          <UserIcon className="h-5 w-5" aria-hidden="true" />
          Canale
        </button>
      </nav>

      {/* Modals */}
      {(showCreateChannel || editingChannel) && user && (
        <AuthChannelModal
          uid={user.uid}
          initialName={user.displayName || ''}
          initialAvatar={user.photoURL || ''}
          existingChannel={editingChannel ? myChannel : null}
          onClose={myChannel ? () => {
            setEditingChannel(false);
            setShowCreateChannel(false);
          } : undefined}
          onSaved={(saved) => {
            setMyChannel(saved);
            setShowCreateChannel(false);
            setEditingChannel(false);
            showToast(editingChannel ? 'Canale aggiornato!' : 'Canale creato con successo!');
            if (view === 'channel' && activeChannelId === saved.id) {
              setActiveChannelId('');
              window.setTimeout(() => setActiveChannelId(saved.id), 0);
            }
          }}
        />
      )}

      {showUpload && myChannel && (
        <UploadModal
          channel={myChannel}
          onClose={() => setShowUpload(false)}
          onPublished={(created) => {
            setShowUpload(false);
            setVideos((prev) => [created, ...prev]);
            setMyChannel((prev) =>
              prev ? { ...prev, videoCount: prev.videoCount + 1 } : prev
            );
            handleOpenVideo(created);
            showToast('Video pubblicato!');
          }}
        />
      )}

      {/* Toast feedback */}
      {toast && (
        <div className="pointer-events-none fixed right-4 bottom-20 z-50 rounded-lg border border-white/15 bg-[#18181b] px-4 py-2.5 text-xs font-semibold text-white shadow-2xl lg:bottom-5">
          {toast}
        </div>
      )}
    </div>
  );
}
