import React, { useEffect, useState, useRef } from 'react'
import { useLocation } from 'react-router-dom';
import { Menu, ChevronDown, Bell, Sun, Moon, LogOut, KeyRound, User, ShoppingCart, BanknoteArrowDown, BanknoteArrowUp, Package, PackagePlus, TriangleAlert } from 'lucide-react';
import { supabase } from "../lib/supabase";
import noProfile from "../assets/no-profile.png";
import AccountSettingsModal from './../components/Modals/AccountSettingsModal';
import ChangePasswordModal from './../components/Modals/ChangePasswordModal';

function Header({ onToggleSidebar, onRoleLoaded }) {
    // --- THEME STATE ---
    const [darkMode, setDarkMode] = useState(
        localStorage.getItem("theme") === "dark"
    );

    // --- DROPDOWN & PROFILE STATE ---
    const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
    const [isNotifMenuOpen, setIsNotifMenuOpen] = useState(false);
    const [profile, setProfile] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const menuRef = useRef(null);
    const notifRef = useRef(null);

    // --- MODAL STATE ---
    const [isAccountSettingsOpen, setIsAccountSettingsOpen] = useState(false);
    const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

    // ✅ NOTIFICATIONS STATE
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);

    const location = useLocation();
    const getPageTitle = (pathname) => {
        const routes = {
            '/dashboard': 'Dashboard',
            '/transactions/Sales': 'Sales',
            '/transactions/Expenses': 'Expenses',
            '/transactions/Balances': 'Balances',
            '/transactions/Ledger': 'Ledger',
            '/inventory': 'Inventory',
            '/customers': 'Customers',
            '/suppliers': 'Suppliers',
            '/activityLog': 'Activity Logs',
            '/accounts': 'Accounts',
        };
        return routes[pathname] || 'Dashboard';
    };

    // --- FETCH PROFILE DATA ---
    useEffect(() => {
        let isMounted = true;
        const fetchProfile = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const { data, error } = await supabase
                        .from('account')
                        .select('*')
                        .eq('user_id', user.id)
                        .maybeSingle();

                    if (!error && data && isMounted) {
                        // Resolve signed URL from private avatars bucket
                        let signedAvatarUrl = null;
                        if (data.avatar_url) {
                            const filename = data.avatar_url.startsWith('http')
                                ? data.avatar_url.split('/avatars/').pop()
                                : data.avatar_url;
                            const { data: signed } = await supabase.storage
                                .from('avatars')
                                .createSignedUrl(filename, 3600);
                            signedAvatarUrl = signed?.signedUrl || null;
                        }
                        setProfile({ ...data, avatar_url: signedAvatarUrl });
                        if (onRoleLoaded) onRoleLoaded(data.role);
                    }
                }
            } catch (err) {
                console.error("Header Profile Error:", err);
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };
        fetchProfile();
        return () => { isMounted = false; };
    }, [onRoleLoaded]);

    // FETCH NOTIFICATIONS
    useEffect(() => {
        const fetchNotifications = async () => {
            try {
                const { data, error } = await supabase
                    .from('activityLogs')
                    .select('*')
                    .order('datetime', { ascending: false })
                    .limit(10);

                if (!error && data) {
                    setNotifications(data);
                    // Count unread (last 24 hours)
                    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
                    const unread = data.filter(n => new Date(n.datetime) > oneDayAgo).length;
                    setUnreadCount(unread);
                }
            } catch (err) {
                console.error('Error fetching notifications:', err);
            }
        };

        fetchNotifications();

        // Real-time subscription
        const channel = supabase
            .channel('header-notifications')
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'activityLogs'
                },
                (payload) => {
                    setNotifications(prev => [payload.new, ...prev].slice(0, 10));
                    setUnreadCount(prev => prev + 1);
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    // FORMAT RELATIVE TIME (e.g. "21 hours ago") — used next to user name
    const formatRelativeTime = (datetime) => {
        const now = new Date();
        const notifTime = new Date(datetime);
        const diffMs = now - notifTime;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins === 1) return '1 minute ago';
        if (diffMins < 60) return `${diffMins} minutes ago`;
        if (diffHours === 1) return '1 hour ago';
        if (diffHours < 24) return `${diffHours} hours ago`;
        if (diffDays === 1) return '1 day ago';
        return `${diffDays} days ago`;
    };

    // FORMAT ABSOLUTE DATE + TIME (e.g. "Jul 10 • 12:48 PM") — used at the bottom
    const formatNotificationDateTime = (datetime) => {
        const notifTime = new Date(datetime);

        const datePart = notifTime.toLocaleDateString('en-US', {
            timeZone: 'Asia/Manila',
            month: 'short',
            day: 'numeric'
        });

        const timePart = notifTime.toLocaleTimeString('en-US', {
            timeZone: 'Asia/Manila',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });

        return `${datePart} • ${timePart}`;
    };

    // --- LOGOUT HANDLER ---
    const handleLogout = async () => {
        try {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
            setIsUserMenuOpen(false);
            window.location.href = "/login";
        } catch (err) {
            alert("Error logging out: " + err.message);
        }
    };

    // --- THEME EFFECT ---
    useEffect(() => {
        if (darkMode) {
            document.documentElement.classList.add("dark");
            localStorage.setItem("theme", "dark");
        } else {
            document.documentElement.classList.remove("dark");
            localStorage.setItem("theme", "light");
        }
    }, [darkMode]);

    // --- CLOSE DROPDOWN ON OUTSIDE CLICK ---
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsUserMenuOpen(false);
            }
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setIsNotifMenuOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const getActivityColor = (activity) => {
        switch (activity) {
            case "New Sale Recorded":
            case "Payment Received":
            case "New Product Added":
                return "text-emerald-700 dark:text-emerald-500";
                
            case "New Expense Recorded":
                return "text-orange-500 dark:text-amber-400";

            case "Low Stock":
                return "text-rose-600 dark:text-rose-500";

            case "Inventory Update":
                return "text-blue-600 dark:text-blue-500";

            default:
                return "text-blue-600 dark:text-blue-500";
        }
    };

    const getIcon = (iconNotif) => {
        switch (iconNotif) {
            case "New Sale Recorded":
                return <ShoppingCart className="inline mr-2" size={25} />;

            case "Payment Received":
                return <BanknoteArrowDown className="inline mr-2" size={25} />;

            case "New Expense Recorded":
                return <BanknoteArrowUp className="inline mr-2" size={25} />;

            case "Inventory Update":
                return <Package className = "inline mr-2" size={25}/>;
            case "New Product Added":
                return <PackagePlus className = "inline mr-2" size = {25}/>;

            case "Low Stock":
                return <TriangleAlert className="inline mr-2" size={25} />;
            default:
                return null; 
        }
    };

    return (
        <>
            <div className="sticky top-0 z-50 w-full flex items-center justify-between p-4 py-5 gap-2 border-b transition-colors duration-300 bg-white border-slate-200 dark:bg-[#111] dark:border-white/10">

                <div className="flex items-center gap-3">
                    <button
                        className="hidden md:block p-2 mt-1 rounded-lg transition-all duration-200 text-black/50 hover:bg-gray-200/50 dark:text-white dark:hover:bg-white/5 border border-black/10 dark:border-white/10"
                        onClick={onToggleSidebar}
                    >
                        <Menu className="w-4 h-4 text-black/60 dark:text-white/60" />
                    </button>

                    <h1 className="text-2xl font-bold text-slate-800 dark:text-white">
                        {getPageTitle(location.pathname)}
                    </h1>
                </div>

                <div className="flex items-center space-x-3">
                    <button
                        onClick={() => setDarkMode(!darkMode)}
                        className="p-2.5 rounded-xl transition-colors hover:bg-gray-200/50 dark:text-white dark:hover:bg-white/5"
                    >
                        {darkMode ? (
                            <Moon className="w-5 h-5 text-blue-500" />
                        ) : (
                            <Sun className="w-5 h-5 text-yellow-400" />
                        )}
                    </button>

                    {/* NOTIFICATIONS DROPDOWN */}
                    <div className="relative" ref={notifRef}>
                        <button
                            onClick={() => setIsNotifMenuOpen(!isNotifMenuOpen)}
                            className={`relative p-2.5 rounded-xl transition-colors text-black/50 dark:text-white ${isNotifMenuOpen ? 'bg-gray-200/50 dark:bg-white/10' : 'hover:bg-gray-200/50 dark:hover:bg-white/5'}`}
                        >
                            <Bell className="w-5 h-5" />
                            {unreadCount > 0 && (
                                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 px-1">
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </span>
                            )}
                        </button>

                        {isNotifMenuOpen && (
                            <div className="absolute right-[-70px] md:right-0 mt-4 w-72 md:w-85 bg-white dark:bg-[#111] border border-slate-200 dark:border-white/10 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in duration-100">
                                <div className="p-4 border-b border-slate-100 dark:border-white/10 flex justify-between items-center">
                                    <h3 className="font-bold text-slate-800 dark:text-white">Notifications</h3>
                                    {unreadCount > 0 && (
                                        <span className="text-[10px] font-bold uppercase bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-500 px-2 py-0.5 rounded-full">
                                            {unreadCount} New
                                        </span>
                                    )}
                                </div>
                                
                                <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                                    {notifications.length > 0 ? (
                                        notifications.map((notif) => (
                                            <div 
                                                key={notif.id}
                                                className="p-4 border-b border-black/10 dark:border-white/15 hover:bg-slate-20 dark:hover:bg-white/5 cursor-pointer transition-colors flex gap-3"
                                            >
                                                <div className={`mt-0.5 ${getActivityColor(notif.activity)}`}>
                                                    {getIcon(notif.activity)}
                                                </div>

                                                <div className="flex-1 min-w-0">
                                                    <div className="flex justify-between items-start gap-2">
                                                        <p className="text-[10px] text-gray-500 dark:text-white/50 font-medium italic">
                                                            {notif.user}
                                                        </p>
                                                        <span className="text-[10px] text-gray-500 dark:text-white/50 font-medium whitespace-nowrap">
                                                            {formatRelativeTime(notif.datetime)}
                                                        </span>
                                                    </div>

                                                    <p className={`text-sm font-bold mt-0.5 ${getActivityColor(notif.activity)}`}>
                                                        {notif.activity}
                                                    </p>

                                                    {(() => {
                                                        const lines = notif.description.split('\n');
                                                        const header = lines[0];
                                                        const changeLines = lines.slice(1);

                                                        return (
                                                            <div className="text-xs text-black/75 dark:text-white/80 bg-black/7 dark:bg-white/8 px-4 py-3 rounded-xl mt-1.5">
                                                                <p className="font-medium">{header}</p>
                                                                {changeLines.length > 1 ? (
                                                                    <ul className="list-disc list-outside pl-4 mt-1 space-y-1">
                                                                        {changeLines.map((line, idx) => (
                                                                            <li key={idx} className="pl-0.5">{line}</li>
                                                                        ))}
                                                                    </ul>
                                                                ) : (
                                                                    <div className="mt-1 space-y-0.5">
                                                                        {changeLines.map((line, idx) => (
                                                                            <p key={idx}>{line}</p>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })()}

                                                    <p className="text-[11px] text-gray-400 dark:text-white/40 mt-1.5">
                                                        {formatNotificationDateTime(notif.datetime)}
                                                    </p>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="p-8 text-center">
                                            <Bell className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                                            <p className="text-sm text-slate-500 dark:text-slate-400">No notifications yet</p>
                                        </div>
                                    )}
                                </div>
                                
                                {notifications.length > 0 && (
                                    <div className="p-2 border-t border-slate-100 dark:border-white/10 text-center">
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* --- USER PROFILE DROPDOWN --- */}
                    <div className="relative" ref={menuRef}>
                        <div 
                          className="flex items-center gap-3 pl-3 border-l border-slate-300 dark:border-white/10 cursor-pointer group"
                          onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                        >
                          <img
                            src={profile?.avatar_url || noProfile}
                            alt="User"
                            className="w-8 h-8 rounded-full ring-2 ring-blue-500 transition-transform group-hover:scale-105"
                          />
                          <div className="hidden md:block">
                            <p className="text-sm font-medium text-slate-700 dark:text-white">
                              {isLoading ? "Fetching..." : (profile?.full_name || "Guest User")}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-white/40">
                              {isLoading ? "Please wait" : (profile?.role || "Staff")}
                            </p>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-500 dark:text-white/50 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} />
                        </div>

                        {isUserMenuOpen && (
                            <div className="absolute right-2 mt-4 w-50 md:w-48 bg-white dark:bg-[#111] border border-slate-200 dark:border-white/10 rounded-xl shadow-xl py-2 z-50 px-2 animate-in fade-in zoom-in duration-100">
                                <button 
                                    onClick={() => {
                                        setIsAccountSettingsOpen(true);
                                        setIsUserMenuOpen(false);
                                    }}
                                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 dark:text-white/80 hover:bg-gray-200/50 dark:hover:bg-white/5 rounded-lg transition-colors"
                                >
                                    <User className="w-4 h-4 text-slate-500 dark:text-white/60" />
                                    Account Settings
                                </button>
                                <button 
                                    onClick={() => {
                                        setIsChangePasswordOpen(true);
                                        setIsUserMenuOpen(false);
                                    }}
                                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 dark:text-white/80 hover:bg-gray-200/50 dark:hover:bg-white/5 rounded-lg transition-colors"
                                >
                                    <KeyRound className="w-4 h-4 text-slate-500 dark:text-white/60" />
                                    Change Password
                                </button>
                                <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                                <button
                                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                    onClick={handleLogout}
                                >
                                    <LogOut className="w-4 h-4" />
                                    Logout
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Modals */}
            <AccountSettingsModal 
                isOpen={isAccountSettingsOpen}
                onClose={() => setIsAccountSettingsOpen(false)}
                currentProfile={profile}
            />

            <ChangePasswordModal 
                isOpen={isChangePasswordOpen}
                onClose={() => setIsChangePasswordOpen(false)}
            />
        </>
    )
}

export default Header;