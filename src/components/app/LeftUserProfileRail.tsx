'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from '../common/SafeImage';
import { 
  Flame, 
  Settings, 
  TrendingUp, 
  Star, 
  Plus, 
  ExternalLink,
  ChevronRight,
  LogOut,
  Sparkles,
  Bell,
  Info,
  Handshake,
  BookOpen,
  Newspaper
} from 'lucide-react';
import { authService } from '../../services/authService';
import { notificationService } from '../../services/notificationService';
import { apiClient } from '../../lib/apiClient';
import { formatThousands } from '../../common/functions/formatThousands';
import { getUserProfileUrl } from '../../common/functions/getUserProfileUrl';

interface LeftUserProfile {
  uid: string;
  name: string;
  username: string;
  headline?: string;
  bio?: string;
  avatarUrl?: string;
  coinsCount: number;
  followersCount: number;
  followingCount: number;
  reachScore: number;
  postsCount: number;
  requestsCount: number;
  savedCount: number;
  completionPercentage: number;
  hasShop?: boolean;
}

interface LeftUserProfileRailProps {
  onOpenCreatePost?: () => void;
}

export default function LeftUserProfileRail({ onOpenCreatePost }: LeftUserProfileRailProps) {
  // Initialize synchronously with cached profile if available to avoid fresh loading skeleton flash
  const [profile, setProfile] = useState<LeftUserProfile | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const cached = localStorage.getItem('bb_user_profile') || localStorage.getItem('user');
      if (cached) {
        const u = JSON.parse(cached);
        const uid = u.uid || u.id;
        if (uid) {
          const role = u.occupation || u.industry || u.category || u.companyName || '';
          return {
            uid,
            name: u.fullname || u.name || 'User',
            username: u.username || 'user',
            headline: role ? `@${u.username || 'user'} · ${role}` : `@${u.username || 'user'}`,
            bio: u.bio || u.description || '',
            avatarUrl: u.profilePicture || u.image || u.photoUrl || undefined,
            coinsCount: Number(u.coinscount || u.coinsCount || u.coins || 0),
            followersCount: Number(u.connectionCount || 0),
            followingCount: Number(u.connectedCount || 0),
            reachScore: Number(u.reachScore || 0),
            postsCount: 0,
            requestsCount: 0,
            savedCount: 0,
            completionPercentage: 75,
            hasShop: Boolean(u.hasShop || u.shopId),
          };
        }
      }
    } catch {}
    return null;
  });

  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const hasCached = !!(localStorage.getItem('bb_user_profile') || localStorage.getItem('user'));
    return !hasCached;
  });
  const [isAuth, setIsAuth] = useState<boolean>(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);

  useEffect(() => {
    const authenticated = authService.isAuthenticated();
    setIsAuth(authenticated);
    if (authenticated) {
      loadUserData();
    } else {
      setLoading(false);
    }
  }, []);

  const loadUserData = async () => {
    try {
      const user = await authService.getCurrentUser();
      if (!user) {
        setLoading(false);
        return;
      }

      // Check unread notifications count
      notificationService.getUnreadCount(user.unReadCount).then((cnt) => {
        setUnreadNotifCount(cnt);
      }).catch(() => {});

      const uid = user.uid || user.id;

      // 1. Connection counts & reach score
      let followers = 0;
      let following = 0;
      let reach = 0;
      try {
        const connRes = await apiClient.get(`/connection/data/${uid}`);
        const connData = connRes.data?.data || connRes.data || {};
        const connections = connData.connections?.data || connData.connections || [];
        const connecteds = connData.connecteds?.data || connData.connecteds || [];
        followers = connections.length || Number(connData.followersCount) || user.connectionCount || 0;
        following = connecteds.length || Number(connData.followingCount) || (user.connecteds?.length ?? 0);
      } catch (e) {
        followers = user.connectionCount || 0;
      }

      try {
        const impactRes = await apiClient.get(`/impact/user/${uid}`);
        const impactData = impactRes.data?.data || impactRes.data || {};
        reach = Number(impactData.totalReachPoints || impactData.reachScore || 0);
      } catch (e) {
        reach = Number(user.reachScore || 0);
      }

      // 2. User posts count
      let postsCount = 0;
      try {
        const postsRes = await apiClient.get(`/post/get-user-posts/${uid}?page=0&size=50`);
        const postRows =
          postsRes.data?.data?.posts?.rows ||
          postsRes.data?.posts?.rows ||
          postsRes.data?.data?.rows ||
          postsRes.data?.data ||
          postsRes.data?.rows ||
          [];
        postsCount = Array.isArray(postRows) ? postRows.length : 0;
      } catch (e) {
        postsCount = 0;
      }

      // 3. Buyer requests count
      let requestsCount = 0;
      try {
        const reqRes = await apiClient.get(`/buyer-request/user/${uid}`);
        const reqData = reqRes.data?.data || reqRes.data?.rows || reqRes.data || [];
        requestsCount = Array.isArray(reqData) ? reqData.length : 0;
      } catch (e) {
        requestsCount = 0;
      }

      // 4. Saved items count from localStorage
      let savedCount = 0;
      try {
        const savedRaw = localStorage.getItem('bb_saved_posts');
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw);
          savedCount = Array.isArray(parsed) ? parsed.length : 0;
        }
      } catch (e) {
        savedCount = 0;
      }

      // 5. Profile completion calculation
      let filledFields = 0;
      const totalFields = 6;
      if (user.fullname || user.name) filledFields++;
      if (user.username) filledFields++;
      if (user.profilePicture || user.image || user.photoUrl) filledFields++;
      if (user.bio || user.about) filledFields++;
      if (user.industry || user.occupation) filledFields++;
      if (user.location || user.country) filledFields++;
      const completionPercentage = Math.round((filledFields / totalFields) * 100);

      // Coins count
      const coins =
        typeof user.coinscount === 'number'
          ? user.coinscount
          : typeof user.coinsCount === 'number'
          ? user.coinsCount
          : typeof user.coins === 'number'
          ? user.coins
          : 0;

      // Headline (e.g. "@chioma · Creative Director · Eze Couture")
      const role = user.occupation || user.industry || user.businessName || '';
      const headline = role ? `@${user.username || 'user'} · ${role}` : `@${user.username || 'user'}`;

      setProfile({
        uid,
        name: user.fullname || user.name || 'Chioma Eze',
        username: user.username || 'chioma',
        headline: headline,
        bio: user.bio || user.about || 'Ready-to-wear and bespoke outfits for weddings and events. Looking for fabric suppliers.',
        avatarUrl: user.profilePicture || user.image || user.photoUrl || undefined,
        coinsCount: coins,
        followersCount: followers,
        followingCount: following,
        reachScore: reach,
        postsCount: postsCount,
        requestsCount: requestsCount,
        savedCount: savedCount,
        completionPercentage: completionPercentage > 0 ? completionPercentage : 70,
        hasShop: Boolean(user.hasShop || user.shopId),
      });
    } catch (err) {
      console.warn('Error loading user profile rail data', err);
    } finally {
      setLoading(false);
    }
  };

  // Avatar Initials
  const getInitials = (name?: string) => {
    if (!name) return 'CE';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <aside className="hidden lg:flex flex-col w-[280px] fixed top-0 left-0 h-screen overflow-y-auto no-scrollbar bg-slate-50 border-r border-slate-200/80 p-4 z-30 select-none">
      {/* Brand Header */}
      <div className="mb-4 px-1 pt-1 flex items-center justify-between">
        <Link href="/feed" className="flex items-center space-x-2.5 group">
          <div className="relative w-8 h-8 rounded-full overflow-hidden shrink-0 shadow-xs">
            <Image
              src="/app_logo_2.png"
              alt="Business Bosses"
              fill
              className="object-contain"
            />
          </div>
          <span className="text-xl font-black tracking-tight text-slate-900 group-hover:text-slate-800 transition-colors">
            Business Bosses
          </span>
        </Link>
        {isAuth && (
          <button
            type="button"
            onClick={() => authService.signOut()}
            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
            title="Log Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>

      {isAuth && profile ? (
        <div className="space-y-3.5">
          {/* Main User Card (Clean white card matching mobile app, no cover banner) */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden p-4">
            {/* Top Row with Avatar & Coins Pill */}
            <div className="flex items-center justify-between gap-3">
              {/* Circular Avatar / Monogram */}
              <Link
                href={getUserProfileUrl({ username: profile.username, uid: profile.uid })}
                className="relative block w-14 h-14 rounded-full overflow-hidden bg-[#99154B] text-white ring-2 ring-slate-100 shadow-xs group shrink-0"
              >
                {profile.avatarUrl ? (
                  <Image
                    src={profile.avatarUrl}
                    alt={profile.name}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-bold text-base tracking-wide bg-[#8B1538]">
                    {getInitials(profile.name)}
                  </div>
                )}
              </Link>

              {/* Coins Pill */}
              <Link
                href="/coins"
                className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200 rounded-full transition-colors shadow-2xs cursor-pointer"
                title="View Coins Balance & History"
              >
                <div className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] flex items-center justify-center leading-none">
                  B
                </div>
                <span className="text-xs font-black text-amber-950">
                  {formatThousands(profile.coinsCount)} Coins
                </span>
              </Link>
            </div>

            {/* Profile Info Body */}
            <div className="pt-3">
              <Link
                href={getUserProfileUrl({ username: profile.username, uid: profile.uid })}
                className="block group"
              >
                <h3 className="text-base font-black text-slate-900 group-hover:text-[#E51927] transition-colors leading-tight">
                  {profile.name}
                </h3>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5 line-clamp-1 leading-snug">
                  {profile.headline}
                </p>
              </Link>

              <p className="text-[11px] text-slate-600 mt-2 line-clamp-3 leading-relaxed">
                {profile.bio || 'Ready-to-wear and bespoke outfits for weddings and events. Looking for fabric suppliers.'}
              </p>

              {/* 3 Stats: Followers, Following, Reach Score */}
              <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-3 gap-1 text-center bg-slate-50/60 rounded-2xl py-2.5 px-1 border border-slate-100">
                <div>
                  <span className="block text-sm font-black text-slate-900 leading-none">
                    {formatThousands(profile.followersCount)}
                  </span>
                  <span className="block text-[9px] font-black uppercase text-slate-400 tracking-wider mt-1">
                    Followers
                  </span>
                </div>
                <div className="border-x border-slate-200/80">
                  <span className="block text-sm font-black text-slate-900 leading-none">
                    {formatThousands(profile.followingCount)}
                  </span>
                  <span className="block text-[9px] font-black uppercase text-slate-400 tracking-wider mt-1">
                    Following
                  </span>
                </div>
                <div>
                  <span className="block text-sm font-black text-slate-900 leading-none">
                    {formatThousands(profile.reachScore)}
                  </span>
                  <span className="block text-[9px] font-black uppercase text-slate-400 tracking-wider mt-1">
                    Reach
                  </span>
                </div>
              </div>

              {/* View full profile > link matching updated mockup */}
              <div className="mt-3.5 pt-2 border-t border-slate-100">
                <Link
                  href={getUserProfileUrl({ username: profile.username, uid: profile.uid })}
                  prefetch={false}
                  className="flex items-center justify-between py-1 px-1 text-xs font-bold text-slate-800 hover:text-[#E51927] transition-colors group"
                >
                  <span className="font-bold">View full profile</span>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#E51927] group-hover:translate-x-0.5 transition-all" />
                </Link>
              </div>
            </div>
          </div>

          {/* Quick Metrics & Complete Profile Card */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-3.5 space-y-2">
            <Link
              href="/profile"
              className="flex items-center justify-between px-2 py-1.5 rounded-xl hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
            >
              <span>My posts</span>
              <span className="text-slate-900 font-black">{profile.postsCount}</span>
            </Link>

            <Link
              href="/requests"
              className="flex items-center justify-between px-2 py-1.5 rounded-xl hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
            >
              <span>My requests</span>
              <span className="text-slate-900 font-black">{profile.requestsCount}</span>
            </Link>

            <Link
              href="/feed"
              className="flex items-center justify-between px-2 py-1.5 rounded-xl hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
            >
              <span>Saved</span>
              <span className="text-slate-900 font-black">{profile.savedCount}</span>
            </Link>

            {/* Complete your profile CTA */}
            <Link
              href="/profile/settings"
              className="flex items-center space-x-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 rounded-2xl text-xs font-bold transition-colors mt-2"
            >
              <Star className="w-3.5 h-3.5 text-[#E51927] fill-[#E51927]" />
              <span>Complete your profile · {profile.completionPercentage}%</span>
            </Link>
          </div>

          {/* Big Solid Crimson "Create Post" Button */}
          <button
            type="button"
            onClick={() => onOpenCreatePost ? onOpenCreatePost() : (window.location.href = '/feed')}
            className="w-full py-3.5 px-4 bg-[#E51927] hover:bg-[#CF1522] text-white rounded-2xl font-bold text-sm shadow-sm hover:shadow-md transition-all active:scale-[0.98] flex items-center justify-center space-x-2 cursor-pointer"
          >
            <div className="w-5 h-5 rounded-full border-2 border-white flex items-center justify-center">
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
            </div>
            <span>Create Post</span>
          </button>

          {/* Quick Footer Links: Settings, Performance & Log Out */}
          <div className="pt-1 flex items-center justify-between px-1 text-xs font-bold text-slate-600">
            <Link
              href="/profile/settings"
              className="flex items-center space-x-1 hover:text-slate-900 transition-colors py-1 px-1.5 rounded-lg hover:bg-slate-100"
              title="Settings"
            >
              <Settings className="w-4 h-4 text-slate-500" />
              <span>Settings</span>
            </Link>
            <Link
              href="/performance"
              className="flex items-center space-x-1 hover:text-slate-900 transition-colors py-1 px-1.5 rounded-lg hover:bg-slate-100"
              title="Performance"
            >
              <TrendingUp className="w-4 h-4 text-slate-500" />
              <span>Performance</span>
            </Link>
            <button
              type="button"
              onClick={() => authService.signOut()}
              className="flex items-center space-x-1 text-red-600 hover:text-red-700 transition-colors py-1 px-1.5 rounded-lg hover:bg-red-50 cursor-pointer"
              title="Log Out"
            >
              <LogOut className="w-4 h-4 text-red-600" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className="p-4 bg-white rounded-3xl border border-slate-200 animate-pulse space-y-4">
          <div className="h-16 bg-slate-100 rounded-2xl" />
          <div className="h-4 bg-slate-100 rounded w-3/4" />
          <div className="h-3 bg-slate-100 rounded w-1/2" />
        </div>
      ) : (
        /* Guest view CTA */
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-50 text-[#E51927] flex items-center justify-center font-bold">
            <Flame className="w-6 h-6" />
          </div>
          <h4 className="font-extrabold text-sm text-slate-900">Join Business Bosses</h4>
          <p className="text-xs text-slate-500">Connect with entrepreneurs, trade services and scale.</p>
          <div className="space-y-2 pt-1">
            <Link
              href="/login"
              className="block w-full py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="block w-full py-2.5 rounded-xl bg-[#E51927] hover:bg-[#CF1522] text-xs font-bold text-white transition-colors shadow-2xs"
            >
              Create Account
            </Link>
          </div>
        </div>
      )}

      {/* Website Navigation Links (Back to About, Become a Partner, Magazine, News) */}
      <div className="mt-4 pt-4 border-t border-slate-200/80 space-y-1">
        <p className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
          Business Bosses
        </p>
        <Link
          href="/"
          className="flex items-center space-x-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-white transition-colors"
        >
          <Info className="w-4 h-4 text-slate-400 shrink-0" />
          <span>About</span>
        </Link>
        <Link
          href="/partners"
          className="flex items-center space-x-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-white transition-colors"
        >
          <Handshake className="w-4 h-4 text-slate-400 shrink-0" />
          <span>Become a Partner</span>
        </Link>
        <Link
          href="/magazine"
          className="flex items-center space-x-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-white transition-colors"
        >
          <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />
          <span>Magazine</span>
        </Link>
        <Link
          href="/news"
          className="flex items-center space-x-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-white transition-colors"
        >
          <Newspaper className="w-4 h-4 text-slate-400 shrink-0" />
          <span>News</span>
        </Link>
      </div>
    </aside>
  );
}
