'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import SafeImage from '../common/SafeImage';
import MobileDrawer from '../app/MobileDrawer';
import {
  Settings,
  MapPin,
  Link as LinkIcon,
  Calendar,
  Sparkles,
  Coins,
  FileText,
  ShoppingBag,
  Share2,
  ExternalLink,
  Loader2,
  Award,
  ArrowLeft,
  MessageSquare,
  UserPlus,
  UserCheck,
  Check,
  Twitter,
  Instagram,
  TrendingUp,
  Users,
  Target,
  Briefcase,
  Store,
  DollarSign,
  ChevronRight,
  ShieldCheck,
  HelpCircle,
  X,
  Search,
  Menu,
  MoreVertical,
  Pencil,
} from 'lucide-react';
import { authService } from '../../services/authService';
import { buyerRequestService, BuyerRequest } from '../../services/buyerRequestService';
import { apiClient } from '../../lib/apiClient';
import PostCard, { Post } from '../feed/PostCard';
import CommentsModal from '../feed/CommentsModal';
import { formatThousands } from '../../common/functions/formatThousands';
import { getUserProfileUrl } from '../../common/functions/getUserProfileUrl';
import MyBizHubView from './MyBizHubView';
import PublicBizCenterView from './PublicBizCenterView';
import { shopService, Shop } from '../../services/shopService';

interface ProfileViewProps {
  initialUsername?: string;
  initialUid?: string;
}

interface ConnectedUser {
  uid: string;
  name?: string;
  surname?: string;
  username?: string;
  companyName?: string;
  photoUrl?: string;
  category?: string;
}

export default function UnifiedProfileView({ initialUsername, initialUid }: ProfileViewProps) {
  // Try to initialize from cached user profile immediately if viewing own profile
  const [currentUser, setCurrentUser] = useState<any>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const cached = localStorage.getItem('bb_user_profile') || localStorage.getItem('user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });

  const [profile, setProfile] = useState<any>(() => {
    if (typeof window === 'undefined') return null;
    // If not visiting an explicit target profile, or matches own username/uid, initialize immediately
    const myUid = localStorage.getItem('userId') || localStorage.getItem('bb_user_uid');
    const cached = localStorage.getItem('bb_user_profile') || localStorage.getItem('user');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        const matchesUid = !initialUid || initialUid === myUid || initialUid === parsed.uid || initialUid === parsed.id;
        const matchesUser = !initialUsername || initialUsername === parsed.username || initialUsername === `@${parsed.username}`;
        if (matchesUid && matchesUser) {
          return parsed;
        }
      } catch {}
    }
    return null;
  });

  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const myUid = localStorage.getItem('userId') || localStorage.getItem('bb_user_uid');
    const cached = localStorage.getItem('bb_user_profile') || localStorage.getItem('user');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        const matchesUid = !initialUid || initialUid === myUid || initialUid === parsed.uid || initialUid === parsed.id;
        const matchesUser = !initialUsername || initialUsername === parsed.username || initialUsername === `@${parsed.username}`;
        if (matchesUid && matchesUser) {
          return false; // Render instantly with cached profile!
        }
      } catch {}
    }
    return true;
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Profile Segments: Profile (User details/tabs) vs My Biz / Biz-Center
  const [activeSegment, setActiveSegment] = useState<'profile' | 'bizCenter'>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get('tab') || urlParams.get('segment');
      if (tabParam === 'biz' || tabParam === 'bizCenter' || tabParam === 'shop' || tabParam === 'mybiz') {
        return 'bizCenter';
      }
    }
    return 'profile';
  });
  const [userShop, setUserShop] = useState<Shop | null>(null);
  const [activeTab, setActiveTab] = useState<'about' | 'posts' | 'requests' | 'deals'>('about');

  // Check URL query on mount for direct tab/segment navigation (e.g. /profile?tab=biz)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get('tab') || urlParams.get('segment');
      if (tabParam === 'biz' || tabParam === 'bizCenter' || tabParam === 'shop' || tabParam === 'mybiz') {
        setActiveSegment('bizCenter');
      }
    }
  }, []);

  // Related data
  const [posts, setPosts] = useState<Post[]>([]);
  const [requests, setRequests] = useState<BuyerRequest[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [commentPost, setCommentPost] = useState<Post | null>(null);
  const [connectionStats, setConnectionStats] = useState<{ followers: number; following: number; reachScore: number }>({
    followers: 0,
    following: 0,
    reachScore: 0,
  });

  // Connections Modal State (Followers / Following / Suggested list)
  const [connectionsModalTab, setConnectionsModalTab] = useState<'followers' | 'following' | 'suggested' | null>(null);
  const [followersList, setFollowersList] = useState<ConnectedUser[]>([]);
  const [followingList, setFollowingList] = useState<ConnectedUser[]>([]);
  const [suggestedList, setSuggestedList] = useState<ConnectedUser[]>([]);
  const [loadingConnectionsModal, setLoadingConnectionsModal] = useState<boolean>(false);
  const [connectionSearchQuery, setConnectionSearchQuery] = useState<string>('');

  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [loadingContent, setLoadingContent] = useState<boolean>(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isPublicOptionsMenuOpen, setIsPublicOptionsMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    loadProfile();
  }, [initialUsername, initialUid]);

  const loadProfile = async () => {
    // Only flash global spinner if we don't already have profile loaded in state
    if (!profile) {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const myUser = await authService.getCurrentUser();
      const myUid = myUser?.uid || authService.getUserId() || '';
      setCurrentUser(myUser || (myUid ? { uid: myUid } : null));

      // Determine target user from props or URL query string (?id=... or ?username=...)
      let targetUsername = initialUsername;
      let targetUid = initialUid;

      // If initialUsername is an alphanumeric UID, prioritize as targetUid
      if (
        targetUsername &&
        !targetUid &&
        (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUsername) ||
          /^[A-Za-z0-9_-]{20,}$/.test(targetUsername))
      ) {
        targetUid = targetUsername;
      }

      if (typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search);
        if (!targetUid && urlParams.get('id')) targetUid = urlParams.get('id') || undefined;
        if (!targetUsername && urlParams.get('username')) targetUsername = urlParams.get('username') || undefined;

        // If pathname is /profile/[username], extract from window.location.pathname
        if (!targetUsername && !targetUid) {
          const match = window.location.pathname.match(/\/profile\/([^/?#]+)/);
          if (match && match[1] && match[1] !== '_' && match[1] !== 'index') {
            const rawParam = decodeURIComponent(match[1]);
            // If the route param is an alphanumeric UID (like Firebase 28-char UID or UUID/hex/digits), prioritize UID
            if (
              /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawParam) ||
              /^[A-Za-z0-9_-]{20,}$/.test(rawParam)
            ) {
              targetUid = rawParam;
            } else {
              targetUsername = rawParam;
            }
          }
        }
      }

      let fetchedUser: any = null;

      // Helper to validate user response object
      const isValidUserObj = (u: any) => u && typeof u === 'object' && !Array.isArray(u) && (u.uid || u.id || u.username);

      // 1. By UID (if targetUid exists)
      if (targetUid) {
        try {
          const res = await apiClient.get(`/users/${encodeURIComponent(targetUid)}`);
          const data = res.data?.data || res.data;
          if (isValidUserObj(data)) {
            fetchedUser = data;
          }
        } catch (e) {
          console.warn('Could not find user by id', e);
        }
      }

      // 2. By username
      if (!fetchedUser && targetUsername && targetUsername !== '_') {
        const cleanName = targetUsername.replace(/^@+/, '').trim();
        try {
          const res = await apiClient.get(`/users/username/${encodeURIComponent(cleanName)}`);
          const data = res.data?.data || res.data;
          if (isValidUserObj(data)) {
            fetchedUser = data;
          }
        } catch (e) {
          console.warn('Could not find user by username, checking fallback', e);
        }

        // If username lookup failed, try looking up as UID in case the URL was /profile/:uid
        if (!fetchedUser) {
          try {
            const res = await apiClient.get(`/users/${encodeURIComponent(cleanName)}`);
            const data = res.data?.data || res.data;
            if (isValidUserObj(data)) {
              fetchedUser = data;
            }
          } catch {}
        }

        // If user not found yet, check if the parameter is a shop name/slug (e.g. /profile/folksfield-global)
        if (!fetchedUser) {
          try {
            const shopRes = await apiClient.get(`/shops/${encodeURIComponent(cleanName)}`);
            const shopData = shopRes.data?.data || shopRes.data;
            if (shopData && shopData.id) {
              setUserShop(shopData);
              if (shopData.user && isValidUserObj(shopData.user)) {
                fetchedUser = shopData.user;
              } else if (shopData.userId) {
                try {
                  const ownerRes = await apiClient.get(`/users/${encodeURIComponent(shopData.userId)}`);
                  const ownerData = ownerRes.data?.data || ownerRes.data;
                  if (isValidUserObj(ownerData)) fetchedUser = ownerData;
                } catch {}
              }
              if (!fetchedUser) {
                fetchedUser = { uid: shopData.userId, name: shopData.name, username: cleanName };
              }
            }
          } catch {}
        }
      }

      // 3. Fallback: Authenticated user's own profile
      if (!fetchedUser) {
        if (myUser && isValidUserObj(myUser)) {
          fetchedUser = myUser;
        } else if (myUid) {
          try {
            const res = await apiClient.get(`/users/${myUid}`);
            const data = res.data?.data || res.data;
            if (isValidUserObj(data)) {
              fetchedUser = data;
            }
          } catch {}
        }
      }

      // If not logged in and on /profile/ without parameters, redirect to login
      if (!fetchedUser && !targetUsername && !targetUid) {
        if (typeof window !== 'undefined' && !authService.isAuthenticated()) {
          window.location.href = '/login';
          return;
        }
      }

      if (!fetchedUser) {
        setErrorMsg('User profile not found. The account may have been changed or removed.');
        setLoading(false);
        return;
      }

      setProfile(fetchedUser);
      const uid = fetchedUser.uid || fetchedUser.id;

      if (uid) {
        // Parallel data loading: posts, buyer requests, partner deals, connections & reach, and shop
        await Promise.allSettled([
          loadPosts(uid, myUid),
          loadBuyerRequests(uid),
          loadDeals(uid),
          loadConnectionStats(uid, myUid),
          shopService.getUserShop(uid).then((s) => {
            if (s) setUserShop(s);
          }),
        ]);
      }
    } catch (err: any) {
      console.error('Error loading profile', err);
      setErrorMsg('Failed to load profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const loadPosts = async (uid: string, currentViewerUid?: string) => {
    try {
      const res = await apiClient.get(`/post/get-user-posts/${uid}?page=0&size=50`);
      const postRows =
        res.data?.data?.posts?.rows ||
        res.data?.posts?.rows ||
        res.data?.data?.rows ||
        res.data?.data ||
        res.data?.rows ||
        res.data ||
        [];

      if (Array.isArray(postRows)) {
        const viewerId = currentViewerUid || authService.getUserId() || '';
        const mapped: Post[] = postRows.map((item: any) => {
          const rawImages = Array.isArray(item.images)
            ? item.images.filter((img: string) => img && typeof img === 'string' && img.trim().length > 0)
            : item.image && typeof item.image === 'string' && item.image.trim().length > 0
            ? [item.image]
            : [];

          return {
            id: String(item.postId || item.id || item._id),
            content: item.title || item.text || item.description || '',
            images: rawImages,
            author: {
              id: String(item.userId || uid),
              name: item.user?.name || item.user?.username || 'Boss',
              username: item.user?.username || 'user',
              avatarUrl: item.user?.photoUrl || '',
              isPro: item.user?.isSubscribed || false,
              hasShop: item.user?.hasShop || false,
            },
            likesCount: Array.isArray(item.likes) ? item.likes.length : Number(item.likesCount || 0),
            commentsCount: Array.isArray(item.comments) ? item.comments.length : Number(item.commentsCount || 0),
            coinsCount: Array.isArray(item.coins) ? item.coins.length : Number(item.coinsCount || 0),
            views: Number(item.views || 0),
            repostsCount: Array.isArray(item.reposts) ? item.reposts.length : Number(item.repostsCount || 0),
            isLiked: Array.isArray(item.likes) && viewerId ? item.likes.some((l: any) => l.userId === viewerId) : false,
            isCoined: Array.isArray(item.coins) && viewerId ? item.coins.some((c: any) => c.userId === viewerId) : false,
            isPolled: !!item.isPolled,
            options: Array.isArray(item.options) ? item.options : [],
            pollvotes: Array.isArray(item.pollvotes) ? item.pollvotes : [],
            isRanked: !!item.isRanked,
            createdAt: item.createdAt || new Date(item.timestamp || Date.now()).toISOString(),
            timestamp: Number(item.timestamp) || (item.createdAt ? new Date(item.createdAt).getTime() : Date.now()),
          };
        });
        setPosts(mapped);
      }
    } catch (e) {
      console.warn('Failed to load user posts', e);
    }
  };

  const loadBuyerRequests = async (uid: string) => {
    try {
      const res = await apiClient.get(`/buyer-request/user/${uid}`);
      const data = res.data?.data || res.data || [];
      if (Array.isArray(data)) {
        setRequests(data);
      } else {
        const allReqs = await buyerRequestService.getBuyerRequests(1, 30);
        setRequests(allReqs.filter((r) => r.userId === uid));
      }
    } catch (e) {
      console.warn('Failed to load buyer requests', e);
    }
  };

  const loadDeals = async (uid: string) => {
    try {
      const res = await apiClient.get(`/partner/user/${uid}`);
      const data = res.data?.data || res.data || [];
      if (Array.isArray(data)) {
        setDeals(data);
      }
    } catch (e) {
      console.warn('Failed to load partner deals', e);
    }
  };

  const loadConnectionStats = async (targetUid: string, myUid: string) => {
    try {
      // Direct call to /connection/data/:userId (Matches mobile ConnectionController.getConnections)
      const connRes = await apiClient.get(`/connection/data/${targetUid}`);
      const connData = connRes.data?.data || connRes.data || {};

      const rawConnections = connData.connections?.data || connData.connections || [];
      const rawConnecteds = connData.connecteds?.data || connData.connecteds || [];
      const rawSuggested = connData.suggestedUsers?.data?.rows || connData.suggestedUsers?.rows || connData.suggestedUsers || [];

      const parsedConnections: ConnectedUser[] = Array.isArray(rawConnections) ? rawConnections : [];
      const parsedConnecteds: ConnectedUser[] = Array.isArray(rawConnecteds) ? rawConnecteds : [];
      const parsedSuggested: ConnectedUser[] = Array.isArray(rawSuggested) ? rawSuggested : [];

      setFollowersList(parsedConnections);
      setFollowingList(parsedConnecteds);
      setSuggestedList(parsedSuggested);

      const followersCount = parsedConnections.length || Number(connData.followersCount) || profile?.connectionCount || 0;
      const followingCount = parsedConnecteds.length || Number(connData.followingCount) || (profile?.connecteds?.length ?? 0);

      // Check if current logged-in user is in followers/following
      if (myUid) {
        const found = parsedConnections.some((u) => u.uid === myUid);
        setIsConnected(found);
      }

      // Reach score: GET /impact/user/:userId
      let reachScore = 0;
      try {
        const impactRes = await apiClient.get(`/impact/user/${targetUid}`);
        const impactData = impactRes.data?.data || impactRes.data || {};
        reachScore = Number(impactData.totalReachPoints || impactData.reachScore || 0);
      } catch {}

      setConnectionStats({
        followers: Number(followersCount) || 0,
        following: Number(followingCount) || 0,
        reachScore: reachScore,
      });
    } catch (e) {
      console.warn('Failed to load connection stats', e);
    }
  };

  const handleOpenConnectionsModal = (tab: 'followers' | 'following' | 'suggested') => {
    setConnectionsModalTab(tab);
    setConnectionSearchQuery('');
  };

  const handleToggleConnect = async () => {
    if (!authService.isAuthenticated()) {
      if (typeof window !== 'undefined') window.location.href = '/login';
      return;
    }
    const targetUid = profile?.uid || profile?.id;
    if (!targetUid || connecting) return;

    setConnecting(true);
    try {
      if (isConnected) {
        await apiClient.post('/connection/disconnect', { connectionId: targetUid });
        setIsConnected(false);
        setConnectionStats((prev) => ({ ...prev, followers: Math.max(0, prev.followers - 1) }));
      } else {
        await apiClient.post('/connection/connect', { connectionId: targetUid });
        setIsConnected(true);
        setConnectionStats((prev) => ({ ...prev, followers: prev.followers + 1 }));
      }
    } catch (err) {
      console.error('Failed to toggle connection', err);
    } finally {
      setConnecting(false);
    }
  };

  const handleConnectWithUserInModal = async (targetUser: ConnectedUser) => {
    if (!authService.isAuthenticated()) {
      window.location.href = '/login';
      return;
    }
    try {
      await apiClient.post('/connection/connect', { connectionId: targetUser.uid });
      // Move to following list or mark as connected
      setFollowingList((prev) => [...prev, targetUser]);
      setSuggestedList((prev) => prev.filter((u) => u.uid !== targetUser.uid));
      setConnectionStats((prev) => ({ ...prev, following: prev.following + 1 }));
    } catch (err) {
      console.error('Failed to connect', err);
    }
  };

  const handleShareProfile = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = window.location.href;
    const shareTitle = profile?.name ? `${profile.name} on Business Bosses` : 'Business Bosses Profile';
    const shareText = `Check out ${profile?.name || 'this profile'} on Business Bosses!`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#F21C29]" />
        <p className="text-sm font-bold text-slate-600">Loading profile...</p>
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-slate-400 p-6 text-center">
        <div className="w-16 h-16 rounded-3xl bg-red-50 text-[#F21C29] flex items-center justify-center mb-3">
          <HelpCircle className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-black text-slate-900 mb-1">Profile Not Found</h2>
        <p className="text-xs text-slate-500 max-w-sm mb-4 leading-relaxed">
          {errorMsg || 'We could not find the requested member profile.'}
        </p>
        <Link
          href="/feed"
          className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
        >
          Return to Feed
        </Link>
      </div>
    );
  }

  const myUid = currentUser?.uid || currentUser?.id || authService.getUserId() || '';
  const myUsername = currentUser?.username || '';
  const profileUid = profile?.uid || profile?.id || '';
  const profileUsername = profile?.username || '';
  const isMe = Boolean(
    (myUid && profileUid && String(myUid) === String(profileUid)) ||
    (myUsername && profileUsername && myUsername.toLowerCase() === profileUsername.toLowerCase())
  );

  const coins = profile?.coinscount ?? profile?.coinsCount ?? profile?.coins ?? 0;
  const isPro = Boolean(profile?.isSubscribed);
  const displayName = profile?.name || profile?.fullname || profile?.username || 'Business Boss';
  const handle = profile?.username || 'boss';

  const getInterestLabel = (type?: string) => {
    switch (type) {
      case 'seller':
        return isMe ? 'I Need Customers & Clients' : 'Needs Customers & Clients';
      case 'investor':
        return isMe ? 'I Need Backers & Funding' : 'Needs Backers & Funding';
      case 'partner':
        return isMe ? 'I Need Suppliers & Partners' : 'Needs Suppliers & Partners';
      case 'mentor':
        return isMe ? 'I Need Mentorship' : 'Needs Mentorship';
      default:
        return null;
    }
  };

  const interestLabel = getInterestLabel(profile?.matchType);

  const bossCount = Number(profile?.bossCount || 0);
  const mentorCount = Number(profile?.mentorCount || 0);
  const backerCount = Number(profile?.backerCount || 0);
  const ambassadorCount = Number(profile?.ambassadorCount || 0);
  const hasAchievements = bossCount > 0 || mentorCount > 0 || backerCount > 0 || ambassadorCount > 0;

  // Filtered connections list based on active modal tab & search
  const activeConnectionsList =
    connectionsModalTab === 'followers'
      ? followersList
      : connectionsModalTab === 'following'
      ? followingList
      : suggestedList;

  const filteredConnections = activeConnectionsList.filter((u) => {
    const q = connectionSearchQuery.toLowerCase();
    const nameMatch = (u.name || '').toLowerCase().includes(q);
    const usernameMatch = (u.username || '').toLowerCase().includes(q);
    const companyMatch = (u.companyName || '').toLowerCase().includes(q);
    return nameMatch || usernameMatch || companyMatch;
  });

  return (
    <div className="w-full max-w-4xl mx-auto pb-20">
      {/* ============================================================== */}
      {/* MOBILE TOP APP BAR (Exact mobile parity: my_profile_screen.dart*/}
      {/* / public_profile_screen.dart)                                  */}
      {/* ============================================================== */}
      <div className="lg:hidden sticky top-0 z-40 bg-white border-b border-slate-100 px-3.5 h-14 flex items-center justify-between -mx-3 sm:-mx-4 -mt-1 mb-2">
        {isMe ? (
          <>
            {/* Left: Help / Analyze Button */}
            <Link
              href="/help"
              className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 hover:text-slate-900 transition-colors"
              title="Help"
            >
              <HelpCircle className="w-5 h-5 stroke-[2]" />
            </Link>

            {/* Center: Cupertino-style Segmented Control (Profile vs My Biz) */}
            <div className="inline-flex p-1 bg-slate-100 rounded-xl shadow-inner">
              <button
                type="button"
                onClick={() => setActiveSegment('profile')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeSegment === 'profile'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Profile
              </button>
              <button
                type="button"
                onClick={() => setActiveSegment('bizCenter')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeSegment === 'bizCenter'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                My Biz
              </button>
            </div>

            {/* Right: Actions (Share Biz Center on My Biz, and Drawer Menu) */}
            <div className="flex items-center gap-1.5">
              {activeSegment === 'bizCenter' && (
                <button
                  type="button"
                  onClick={async () => {
                    const shopSlug = userShop?.name
                      ? userShop.name.trim().toLowerCase().replace(/\s+/g, '-')
                      : profileUsername || myUsername || profileUid || myUid;
                    const storeUrl = typeof window !== 'undefined'
                      ? `${window.location.origin}/biz-center/${encodeURIComponent(shopSlug)}`
                      : '';
                    const storeTitle = userShop?.name || `${displayName}'s Biz Center`;
                    if (typeof navigator !== 'undefined' && navigator.share) {
                      try {
                        await navigator.share({
                          title: storeTitle,
                          text: `Check out ${storeTitle} on Business Bosses`,
                          url: storeUrl,
                        });
                        return;
                      } catch (err: any) {
                        if (err?.name === 'AbortError') return;
                      }
                    }
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      await navigator.clipboard.writeText(storeUrl);
                      toast.success('Biz Center link copied!');
                    }
                  }}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#F21C29] hover:bg-red-50 transition-colors"
                  aria-label="Share Biz Center"
                  title="Share Biz Center"
                >
                  <Share2 className="w-5 h-5 stroke-[2.2]" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-800 hover:bg-slate-100 transition-colors relative"
                aria-label="Open Menu"
              >
                <Menu className="w-6 h-6 stroke-[2.2]" />
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Public Profile: Back button, Name/Segmented, 3-dots */}
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.history.length > 1) {
                  window.history.back();
                } else {
                  window.location.href = '/feed';
                }
              }}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-800 hover:bg-slate-100 transition-colors"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
            </button>

            <div className="inline-flex p-1 bg-slate-100 rounded-xl shadow-inner">
              <button
                type="button"
                onClick={() => setActiveSegment('profile')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeSegment === 'profile'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Profile
              </button>
              <button
                type="button"
                onClick={() => setActiveSegment('bizCenter')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeSegment === 'bizCenter'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Biz-Center
              </button>
            </div>

            {/* Public Options / Share 3-dots */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsPublicOptionsMenuOpen(!isPublicOptionsMenuOpen)}
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
                aria-label="More Options"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {isPublicOptionsMenuOpen && (
                <div className="absolute right-0 top-10 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 z-50 animate-in fade-in zoom-in-95">
                  <button
                    type="button"
                    onClick={() => {
                      handleShareProfile();
                      setIsPublicOptionsMenuOpen(false);
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Share2 className="w-4 h-4 text-slate-400" />
                    <span>Share Profile</span>
                  </button>
                  <Link
                    href={`/inbox`}
                    onClick={() => setIsPublicOptionsMenuOpen(false)}
                    className="w-full px-4 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <MessageSquare className="w-4 h-4 text-slate-400" />
                    <span>Send Message</span>
                  </Link>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Mobile Drawer (Toggled from profile top bar) */}
      <MobileDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        coinsCount={coins}
      />

      {/* ============================================================== */}
      {/* DESKTOP SEGMENT SWITCHER (Profile vs My Biz / Biz-Center)       */}
      {/* ============================================================== */}
      <div className="hidden lg:flex justify-center mb-6">
        <div className="inline-flex p-1 bg-slate-200/80 rounded-2xl shadow-inner">
          <button
            type="button"
            onClick={() => setActiveSegment('profile')}
            className={`px-6 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
              activeSegment === 'profile'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Profile
          </button>
          <button
            type="button"
            onClick={() => setActiveSegment('bizCenter')}
            className={`px-6 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
              activeSegment === 'bizCenter'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {isMe ? 'My Biz' : 'Biz-Center'}
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* BIZ-CENTER SEGMENT (Parity with Mobile BottomNavScreen / Shop)   */}
      {/* ============================================================== */}
      {activeSegment === 'bizCenter' ? (
        isMe ? (
          <MyBizHubView
            userId={profile?.uid || profile?.id || ''}
            username={profile?.username || ''}
            isPro={isPro}
          />
        ) : (
          <PublicBizCenterView
            user={profile}
            shop={userShop}
            onBackToProfile={() => setActiveSegment('profile')}
          />
        )
      ) : (
        /* ============================================================== */
        /* MAIN PROFILE VIEW (Both My Profile & Public Profile Parity)     */
        /* ============================================================== */
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* ============================================================== */}
          {/* MOBILE PROFILE HEADER (Exact UserProfileTile Parity)            */}
          {/* ============================================================== */}
          <div className="lg:hidden p-4 border-b border-slate-100">
            <div className="flex items-start gap-3.5 mb-3">
              {/* Avatar circle (96x96) + Boss of the week badge */}
              <div className="flex flex-col items-center shrink-0">
                <div className="relative w-20 h-20 rounded-full border border-slate-100 bg-slate-100 overflow-hidden shadow-2xs">
                  {profile?.photoUrl ? (
                    <SafeImage
                      src={profile.photoUrl}
                      alt={displayName}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-200 text-slate-600 font-black text-2xl">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                {profile?.isRanked && (
                  <div className="flex flex-col items-center mt-1">
                    <div className="w-8 h-8 rounded-full bg-white shadow-md border border-slate-100 p-1.5 flex items-center justify-center">
                      <img src="/icons/bosseek.svg" alt="Boss of the Week" className="w-5 h-5" />
                    </div>
                    <span className="text-[9px] font-bold text-slate-700 leading-tight mt-0.5">
                      Boss of the week
                    </span>
                  </div>
                )}
              </div>

              {/* User Details Column */}
              <div className="min-w-0 flex-1 pt-0.5">
                {/* Match Type Pill */}
                {profile?.matchType && (
                  <Link
                    href="/matching"
                    className="inline-flex items-center gap-0.5 text-[#095DED] text-xs font-bold mb-1 hover:underline"
                  >
                    <span>Find Your Match</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                )}

                {/* Name + Verified Badge */}
                <div className="flex items-center gap-1.5 mb-0.5">
                  <h1 className="text-base sm:text-lg font-black text-slate-900 truncate">
                    {displayName}
                  </h1>
                  {isPro && (
                    <img
                      src="/icons/premiumbadge.svg"
                      alt="Pro Member"
                      className="w-3.5 h-3.5 shrink-0"
                    />
                  )}
                </div>

                {/* Category | Company */}
                <div className="text-xs font-bold text-slate-700 truncate mb-0.5">
                  {profile?.category || ''}
                  {profile?.category && profile?.companyName ? ' | ' : ''}
                  {profile?.companyName || ''}
                </div>

                {/* Location */}
                {profile?.location && (
                  <p className="text-xs text-slate-500 truncate mb-2">
                    {profile.location}
                  </p>
                )}

                {/* Upgrade to Pro Button if not subscribed */}
                {!isPro && (
                  <Link
                    href="/subscription"
                    className="inline-flex items-center px-4 py-1.5 rounded-full bg-[#F21C29] hover:bg-[#D01420] text-white text-xs font-bold shadow-xs transition-transform active:scale-95"
                  >
                    Upgrade to Pro
                  </Link>
                )}
              </div>
            </div>

            {/* Mobile 3 Stats Columns */}
            <div className="grid grid-cols-3 gap-2 py-2 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => handleOpenConnectionsModal('followers')}
                className="py-1"
              >
                <span className="block text-base font-black text-slate-900 leading-tight">
                  {connectionStats.followers >= 1000
                    ? `${(connectionStats.followers / 1000).toFixed(1).replace(/\.0$/, '')}k`
                    : connectionStats.followers}
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  Followers
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenConnectionsModal('following')}
                className="py-1 border-x border-slate-100"
              >
                <span className="block text-base font-black text-slate-900 leading-tight">
                  {connectionStats.following >= 1000
                    ? `${(connectionStats.following / 1000).toFixed(1).replace(/\.0$/, '')}k`
                    : connectionStats.following}
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  Following
                </span>
              </button>

              <Link
                href={
                  profile?.id || profile?.uid
                    ? `/performance?userId=${profile.id || profile.uid}`
                    : '/performance'
                }
                className="py-1 block"
              >
                <span className="block text-base font-black text-slate-900 leading-tight">
                  {connectionStats.reachScore >= 1000
                    ? `${(connectionStats.reachScore / 1000).toFixed(1).replace(/\.0$/, '')}k`
                    : connectionStats.reachScore}
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  Reach Score
                </span>
              </Link>
            </div>

            {/* Mobile Outline Button Header (Edit / Earn / Invite for My Profile; Follow / Message / Share for Public Profile) */}
            <div className="grid grid-cols-3 gap-2 pt-3">
              {isMe ? (
                <>
                  <Link
                    href="/profile/settings"
                    className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl border border-[#F21C29] text-[#F21C29] hover:bg-red-50 text-xs font-bold transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </Link>

                  <Link
                    href="/coins"
                    className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl border border-[#F21C29] text-[#F21C29] hover:bg-red-50 text-xs font-bold transition-colors"
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-amber-500 text-white font-black text-[9px] flex items-center justify-center leading-none">
                      B
                    </div>
                    <span>Earn</span>
                  </Link>

                  <Link
                    href="/invite"
                    className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl border border-[#F21C29] text-[#F21C29] hover:bg-red-50 text-xs font-bold transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Invite</span>
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleToggleConnect}
                    disabled={connecting}
                    className={`flex items-center justify-center gap-1 py-2 px-1 rounded-xl text-xs font-bold transition-all ${
                      isConnected
                        ? 'border border-[#F21C29] text-[#F21C29] bg-white hover:bg-red-50'
                        : 'bg-[#F21C29] text-white hover:bg-[#D01420]'
                    }`}
                  >
                    {connecting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isConnected ? (
                      <span>Following</span>
                    ) : (
                      <span>Follow</span>
                    )}
                  </button>

                  <Link
                    href={`/inbox`}
                    className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl border border-[#F21C29] text-[#F21C29] hover:bg-red-50 text-xs font-bold transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Message</span>
                  </Link>

                  <button
                    type="button"
                    onClick={handleShareProfile}
                    className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl border border-[#F21C29] text-[#F21C29] hover:bg-red-50 text-xs font-bold transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{copiedLink ? 'Copied' : 'Share'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* ============================================================== */}
          {/* DESKTOP PROFILE HEADER DETAILS (Preserved for Large Screens)     */}
          {/* ============================================================== */}
          <div className="hidden lg:block p-5 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              {/* Avatar with Gold Star & Pro Member Badge */}
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-slate-100 bg-slate-100 overflow-hidden shadow-sm shrink-0">
                {profile?.photoUrl ? (
                  <SafeImage
                    src={profile.photoUrl}
                    alt={displayName}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-200 text-slate-600 font-black text-3xl">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                {isPro && (
                  <div
                    className="absolute bottom-1 right-1 p-1 bg-amber-400 rounded-full border-2 border-white shadow-xs"
                    title="Verified Pro Member"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-slate-950 fill-slate-950" />
                  </div>
                )}
              </div>

              {/* Action Buttons: Connect / Message / Settings / Share */}
              <div className="flex items-center gap-2.5 flex-wrap">
                {/* Share / Copy Profile Button */}
                <button
                  type="button"
                  onClick={handleShareProfile}
                  className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shadow-2xs flex items-center gap-1.5 text-xs font-bold"
                  title="Share profile link"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-500" />
                      <span className="hidden sm:inline text-emerald-600">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Share</span>
                    </>
                  )}
                </button>

                {isMe ? (
                  <>
                    <Link
                      href="/coins"
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100/90 border border-amber-200/80 text-amber-700 text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                      title="View Coins Balance & History"
                    >
                      <Coins className="w-4 h-4 text-amber-500" />
                      <span>{formatThousands(coins)} Coins</span>
                    </Link>

                    <Link
                      href="/profile/settings"
                      className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shadow-2xs"
                      title="Settings"
                    >
                      <Settings className="w-4 h-4" />
                    </Link>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleToggleConnect}
                      disabled={connecting}
                      className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs ${
                        isConnected
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                          : 'bg-[#F21C29] hover:bg-[#D01420] text-white'
                      }`}
                    >
                      {connecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isConnected ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Connected</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Connect</span>
                        </>
                      )}
                    </button>

                    {userShop && (
                      <button
                        type="button"
                        onClick={() => setActiveSegment('bizCenter')}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-[#F21C29] hover:from-red-700 hover:to-[#D01420] text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs"
                      >
                        <Store className="w-3.5 h-3.5" />
                        <span>Visit Biz-Center</span>
                      </button>
                    )}

                    <Link
                      href={`/inbox`}
                      className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* User Display Information */}
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-0.5">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                  {displayName}
                </h1>
                {isPro && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-2xs">
                    PRO
                  </span>
                )}
                {profile?.isRanked && (
                  <span className="px-2 py-0.5 rounded-full bg-red-50 text-[#F21C29] border border-red-200 text-[10px] font-bold">
                    Boss of the Week
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 mb-3">
                <span className="font-semibold text-slate-700">@{handle}</span>
                {profile?.category && (
                  <>
                    <span>•</span>
                    <span className="text-slate-600 font-medium">{profile.category}</span>
                  </>
                )}
                {profile?.companyName && (
                  <>
                    <span>•</span>
                    <span className="text-slate-600 font-medium">{profile.companyName}</span>
                  </>
                )}
              </div>

              {/* Bio */}
              {profile?.bio && (
                <p className="text-xs sm:text-sm text-slate-700 max-w-2xl leading-relaxed mb-4 whitespace-pre-wrap">
                  {profile.bio}
                </p>
              )}

              {/* Meta Indicators: Location, Website, Socials */}
              <div className="flex flex-wrap items-center gap-y-2 gap-x-4 text-xs text-slate-500">
                {profile?.industry && (
                  <div className="flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-slate-400" />
                    <span>{profile.industry}</span>
                  </div>
                )}
                {profile?.location && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{profile.location}</span>
                  </div>
                )}
                {profile?.website && (
                  <div className="flex items-center gap-1.5 text-[#F21C29] font-medium">
                    <LinkIcon className="w-3.5 h-3.5" />
                    <a
                      href={profile.website.startsWith('http') ? profile.website : `https://${profile.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      {profile.website.replace(/^https?:\/\//, '')}
                    </a>
                  </div>
                )}
                {profile?.twitter && (
                  <div className="flex items-center gap-1.5 text-sky-500 font-medium">
                    <Twitter className="w-3.5 h-3.5" />
                    <a
                      href={`https://twitter.com/${profile.twitter.replace('@', '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      @{profile.twitter.replace('@', '')}
                    </a>
                  </div>
                )}
                {profile?.instagram && (
                  <div className="flex items-center gap-1.5 text-pink-500 font-medium">
                    <Instagram className="w-3.5 h-3.5" />
                    <a
                      href={`https://instagram.com/${profile.instagram.replace('@', '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      @{profile.instagram.replace('@', '')}
                    </a>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>Member</span>
                </div>
              </div>
            </div>

            {/* Desktop 3-Tile Stats Bar */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 p-3 bg-slate-50/80 rounded-2xl border border-slate-100 mb-6 text-center">
              <button
                type="button"
                onClick={() => handleOpenConnectionsModal('followers')}
                className="p-2 rounded-xl hover:bg-white hover:shadow-xs transition-all cursor-pointer text-center group"
              >
                <span className="block text-base sm:text-lg font-black text-slate-900 group-hover:text-[#F21C29] transition-colors">
                  {formatThousands(connectionStats.followers)}
                </span>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Followers
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenConnectionsModal('following')}
                className="p-2 rounded-xl hover:bg-white hover:shadow-xs transition-all cursor-pointer text-center border-x border-slate-200/80 group"
              >
                <span className="block text-base sm:text-lg font-black text-slate-900 group-hover:text-[#F21C29] transition-colors">
                  {formatThousands(connectionStats.following)}
                </span>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Following
                </span>
              </button>

              <Link
                href={
                  profile?.id || profile?.uid
                    ? `/performance?userId=${profile.id || profile.uid}`
                    : '/performance'
                }
                className="p-2 rounded-xl hover:bg-white hover:shadow-xs transition-all cursor-pointer text-center group block"
                title="View Reach Score & Leaderboard Performance"
              >
                <span className="block text-base sm:text-lg font-black text-slate-900 group-hover:scale-105 transition-transform">
                  {formatThousands(connectionStats.reachScore)}
                </span>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider group-hover:text-slate-800 transition-colors">
                  Reach
                </span>
              </Link>
            </div>
          </div>

            {/* ============================================================== */}
            {/* TABS (Mobile Parity: About, Posts, Requests, Deals)              */}
            {/* ============================================================== */}
            <div className="bg-[#F9F9F9] border-t border-b border-slate-200/80 flex gap-6 px-4 text-xs sm:text-sm font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('about')}
                className={`py-3 border-b-2 transition-colors ${
                  activeTab === 'about'
                    ? 'border-[#F21C29] text-[#F21C29]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                About
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('posts')}
                className={`py-3 border-b-2 transition-colors ${
                  activeTab === 'posts'
                    ? 'border-[#F21C29] text-[#F21C29]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Posts ({posts.length})
              </button>
              {requests.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className={`py-3 border-b-2 transition-colors ${
                    activeTab === 'requests'
                      ? 'border-[#F21C29] text-[#F21C29]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Requests ({requests.length})
                </button>
              )}
              {deals.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('deals')}
                  className={`py-3 border-b-2 transition-colors ${
                    activeTab === 'deals'
                      ? 'border-[#F21C29] text-[#F21C29]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Deals ({deals.length})
                </button>
              )}
            </div>

            {/* ============================================================== */}
            {/* TAB BODY                                                       */}
            {/* ============================================================== */}
            <div className="pt-4 px-4 sm:px-6">
              {loadingContent ? (
                <div className="py-12 flex justify-center text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#F21C29]" />
                </div>
              ) : activeTab === 'about' ? (
                <div className="space-y-4 max-w-2xl text-xs sm:text-sm pb-6">
                  {/* Bio (Exact profileinfodisplay parity) */}
                  {profile?.bio ? (
                    <p className="text-slate-800 text-sm font-semibold leading-relaxed whitespace-pre-wrap">
                      {profile.bio}
                    </p>
                  ) : (
                    <p className="text-slate-400 text-xs italic">
                      No bio provided yet.
                    </p>
                  )}

                  {/* Social Links (Matching profileinfodisplay row) */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 pb-2">
                    {profile?.website && (
                      <a
                        href={profile.website.startsWith('http') ? profile.website : `https://${profile.website}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-slate-700 hover:text-[#F21C29] font-medium underline"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                        <span>{profile.website.replace(/^https?:\/\//, '')}</span>
                      </a>
                    )}
                    {profile?.twitter && (
                      <a
                        href={`https://twitter.com/${profile.twitter.replace('@', '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                        title="Twitter / X"
                      >
                        <Twitter className="w-3.5 h-3.5 fill-current" />
                      </a>
                    )}
                    {profile?.instagram && (
                      <a
                        href={`https://instagram.com/${profile.instagram.replace('@', '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                        title="Instagram"
                      >
                        <Instagram className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  {/* Achievements Cards (Exact WinnerCard design parity) */}
                  {hasAchievements && (
                    <div className="pt-2">
                      <h3 className="text-base font-bold text-slate-800 mb-2.5">
                        Achievements
                      </h3>
                      <div className="space-y-2.5">
                        {bossCount > 0 && (
                          <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-red-500 p-3.5 text-white shadow-md flex items-center justify-between">
                            <span className="font-black text-xs sm:text-sm tracking-wider uppercase">
                              BOSS OF THE WEEK
                            </span>
                            <div className="bg-white/95 rounded-full px-2.5 py-0.5 text-slate-900 font-black text-xs flex items-center gap-1 shadow-xs">
                              <span className="text-amber-500">🏆</span>
                              <span>×{bossCount}</span>
                            </div>
                          </div>
                        )}
                        {mentorCount > 0 && (
                          <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-blue-400 via-sky-500 to-cyan-500 p-3.5 text-white shadow-md flex items-center justify-between">
                            <span className="font-black text-xs sm:text-sm tracking-wider uppercase">
                              MENTOR OF THE WEEK
                            </span>
                            <div className="bg-white/95 rounded-full px-2.5 py-0.5 text-slate-900 font-black text-xs flex items-center gap-1 shadow-xs">
                              <span className="text-blue-500">🎓</span>
                              <span>×{mentorCount}</span>
                            </div>
                          </div>
                        )}
                        {backerCount > 0 && (
                          <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-600 p-3.5 text-white shadow-md flex items-center justify-between">
                            <span className="font-black text-xs sm:text-sm tracking-wider uppercase">
                              BACKER OF THE WEEK
                            </span>
                            <div className="bg-white/95 rounded-full px-2.5 py-0.5 text-slate-900 font-black text-xs flex items-center gap-1 shadow-xs">
                              <span className="text-emerald-500">📈</span>
                              <span>×{backerCount}</span>
                            </div>
                          </div>
                        )}
                        {ambassadorCount > 0 && (
                          <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-rose-400 via-pink-500 to-fuchsia-600 p-3.5 text-white shadow-md flex items-center justify-between">
                            <span className="font-black text-xs sm:text-sm tracking-wider uppercase">
                              AMBASSADOR
                            </span>
                            <div className="bg-white/95 rounded-full px-2.5 py-0.5 text-slate-900 font-black text-xs flex items-center gap-1 shadow-xs">
                              <span className="text-pink-500">🤝</span>
                              <span>×{ambassadorCount}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Interests Section (Matching profileinfodisplay) */}
                  {(isMe || interestLabel) && (
                    <div className="pt-2">
                      <h3 className="text-base font-bold text-slate-800 mb-2">
                        Interests
                      </h3>
                      {interestLabel ? (
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                              Networking Goal
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-slate-900">
                              {interestLabel}
                            </span>
                          </div>
                          <Target className="w-5 h-5 text-[#F21C29]" />
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic">
                          No interests selected yet.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Pro Member Callout */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                    <div>
                      <h4 className="font-black text-slate-900 text-sm">Verified Pro Member</h4>
                      <p className="text-slate-500 text-xs mt-0.5">
                        {isPro
                          ? 'This member is an active verified Pro on Business Bosses.'
                          : 'Unlock higher search rankings, verified badge, and priority inquiries.'}
                      </p>
                    </div>
                    {isMe && (
                      <Link
                        href="/subscription"
                        className="px-4 py-2 rounded-xl bg-[#F21C29] text-white font-bold text-xs hover:bg-[#D01420] transition-colors shadow-xs shrink-0"
                      >
                        {isPro ? 'Manage' : 'Upgrade'}
                      </Link>
                    )}
                  </div>
                </div>
              ) : activeTab === 'posts' ? (
                <div>
                  {posts.length === 0 ? (
                    <div className="py-14 text-center text-slate-400">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center mb-2">
                        <FileText className="w-6 h-6 text-slate-400" />
                      </div>
                      <p className="text-sm font-bold text-slate-700">No Posts Found</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Posts and updates published by this user will appear here.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Mobile View: 2-column Grid matching profilepostsdisplay.dart & post_grid_item.dart */}
                      <div className="grid grid-cols-2 gap-2 lg:hidden pb-10">
                        {posts.map((post) => (
                          <div
                            key={post.id}
                            onClick={() => setCommentPost(post)}
                            className="aspect-square bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 relative cursor-pointer group shadow-2xs"
                          >
                            {post.images && post.images.length > 0 ? (
                              <img
                                src={post.images[0]}
                                alt={post.content || 'Post thumbnail'}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                            ) : (
                              <div className="w-full h-full p-3 bg-white flex flex-col justify-between text-left">
                                <p className="text-xs text-slate-800 line-clamp-4 font-normal leading-relaxed">
                                  {post.content || 'Post update'}
                                </p>
                                <div className="text-[10px] text-slate-400 font-medium">
                                  {post.views || 0} views
                                </div>
                              </div>
                            )}

                            {/* Multi-image indicator */}
                            {post.images && post.images.length > 1 && (
                              <div className="absolute top-2 right-2 bg-black/60 text-white rounded-md px-1.5 py-0.5 text-[9px] font-bold">
                                1/{post.images.length}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Desktop View: Full Post Cards */}
                      <div className="hidden lg:block space-y-4">
                        {posts.map((post) => (
                          <PostCard
                            key={post.id}
                            post={post}
                            onOpenComments={(p) => setCommentPost(p)}
                            onPostUpdated={(updated) => {
                              setPosts((prev) =>
                                prev.map((item) => (item.id === updated.id ? updated : item))
                              );
                            }}
                            onPostDeleted={(postId) => {
                              setPosts((prev) => prev.filter((item) => item.id !== postId));
                            }}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : activeTab === 'requests' ? (
                <div>
                  {requests.length === 0 ? (
                    <div className="py-14 text-center text-slate-400">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center mb-2">
                        <Briefcase className="w-6 h-6 text-slate-400" />
                      </div>
                      <p className="text-sm font-bold text-slate-700">No buyer requests found</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Inquiries posted by this member will be listed here.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {requests.map((req: any) => (
                        <div
                          key={req.id || req.requestId}
                          className="p-4 rounded-2xl border border-slate-200/90 bg-white shadow-2xs hover:border-red-300 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-[#F21C29]">
                              {req.category || 'Request'}
                            </span>
                            <span className="text-xs font-black text-[#F21C29]">
                              {req.currency || '$'}{req.budgetStart != null ? req.budgetStart : req.budget || 'Open'}
                              {req.budgetEnd ? ` - ${req.currency || '$'}${req.budgetEnd}` : ''}
                            </span>
                          </div>
                          <h4 className="font-extrabold text-slate-900 text-sm mb-1 leading-snug line-clamp-1">
                            {req.title || req.productName}
                          </h4>
                          <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">
                            {req.description}
                          </p>
                          <Link
                            href={`/requests`}
                            className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 hover:text-[#F21C29]"
                          >
                            <span>View in Requests</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* Deals Tab */
                <div>
                  {deals.length === 0 ? (
                    <div className="py-14 text-center text-slate-400">
                      <p className="text-sm font-bold text-slate-700">No partner deals active</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {deals.map((deal: any) => (
                        <div
                          key={deal.id}
                          className="p-4 rounded-2xl border border-slate-200/90 bg-white flex items-center gap-3.5"
                        >
                          {deal.companyPhoto && (
                            <img
                              src={deal.companyPhoto}
                              alt={deal.companyName}
                              className="w-12 h-12 rounded-xl object-cover border border-slate-200"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-slate-900 text-sm truncate">
                              {deal.companyName}
                            </h4>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {deal.companyDescription}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
      )}

      {/* ============================================================== */}
      {/* ALL CONNECTIONS MODAL (Followers, Following, Suggested Parity)  */}
      {/* ============================================================== */}
      {connectionsModalTab && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-50 text-[#F21C29] flex items-center justify-center font-bold">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-base leading-tight">
                    Connections
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Network members connected to {displayName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConnectionsModalTab(null)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Segmented Controller (Followers vs Following vs Suggested) */}
            <div className="p-3 border-b border-slate-100 bg-slate-50/70 shrink-0">
              <div className="grid grid-cols-3 p-1 bg-slate-200/80 rounded-xl gap-1 text-xs font-bold mb-3">
                <button
                  type="button"
                  onClick={() => setConnectionsModalTab('followers')}
                  className={`py-2 rounded-lg transition-all ${
                    connectionsModalTab === 'followers'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Followers ({followersList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConnectionsModalTab('following')}
                  className={`py-2 rounded-lg transition-all ${
                    connectionsModalTab === 'following'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Following ({followingList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConnectionsModalTab('suggested')}
                  className={`py-2 rounded-lg transition-all ${
                    connectionsModalTab === 'suggested'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Suggested ({suggestedList.length})
                </button>
              </div>

              {/* Live Search inside connections */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={`Search ${connectionsModalTab}...`}
                  value={connectionSearchQuery}
                  onChange={(e) => setConnectionSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 outline-none focus:border-red-400 transition-all placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* List Body */}
            <div className="p-4 overflow-y-auto flex-1 divide-y divide-slate-100">
              {filteredConnections.length === 0 ? (
                <div className="py-14 text-center text-slate-400">
                  <Users className="w-10 h-10 mx-auto mb-2 opacity-30 text-[#F21C29]" />
                  <p className="text-sm font-bold text-slate-700">No members found</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {connectionsModalTab === 'followers'
                      ? 'No followers found for this account.'
                      : connectionsModalTab === 'following'
                      ? 'This member is not following any accounts yet.'
                      : 'No recommendations available right now.'}
                  </p>
                </div>
              ) : (
                filteredConnections.map((user) => {
                  const userIsMe = user.uid === myUid;
                  const isFollowingThisUser = followingList.some((f) => f.uid === user.uid);

                  return (
                    <div
                      key={user.uid}
                      className="py-3 flex items-center justify-between gap-3 first:pt-0 last:pb-0"
                    >
                      <Link
                        href={getUserProfileUrl({ username: user.username, uid: user.uid })}
                        onClick={() => setConnectionsModalTab(null)}
                        className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-85 transition-opacity"
                      >
                        {user.photoUrl ? (
                          <img
                            src={user.photoUrl}
                            alt={user.name || 'User'}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-xs shrink-0 border border-slate-200">
                            {(user.name || user.username || 'U').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm truncate leading-tight">
                            {user.name ? `${user.name} ${user.surname || ''}` : user.username || 'Business Boss'}
                          </h4>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            @{user.username || 'boss'}
                            {user.category ? ` • ${user.category}` : ''}
                          </p>
                        </div>
                      </Link>

                      {!userIsMe && (
                        <div className="shrink-0 flex items-center gap-1.5">
                          {connectionsModalTab === 'suggested' && !isFollowingThisUser ? (
                            <button
                              type="button"
                              onClick={() => handleConnectWithUserInModal(user)}
                              className="px-3 py-1.5 rounded-xl bg-[#F21C29] hover:bg-[#D01420] text-white text-xs font-bold transition-all shadow-2xs"
                            >
                              Connect
                            </button>
                          ) : (
                            <Link
                              href={`/inbox`}
                              onClick={() => setConnectionsModalTab(null)}
                              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                              title="Message"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setConnectionsModalTab(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-all"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post Comments Modal */}
      {commentPost && (
        <CommentsModal
          isOpen={!!commentPost}
          onClose={() => setCommentPost(null)}
          postId={commentPost.id}
          authorUid={commentPost.author.id}
          initialComments={commentPost.comments}
          onCommentAdded={() => {
            setPosts((prev) =>
              prev.map((p) =>
                p.id === commentPost.id
                  ? { ...p, commentsCount: (p.commentsCount || 0) + 1 }
                  : p
              )
            );
          }}
        />
      )}
    </div>
  );
}
