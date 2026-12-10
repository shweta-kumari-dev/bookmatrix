import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  BookOpen,
  CheckCheck,
  ChevronDown,
  IndianRupee,
  LogOut,
  Menu,
  RotateCcw,
  Search,
  Settings,
  UserRound,
} from "lucide-react";

import API from "../../services/api";

const formatRelativeTime = (dateValue) => {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
};

const getNotificationIcon = (type) => {
  switch (type) {
    case "issue_requested":
    case "borrow_issued":
    case "issue_approved":
      return {
        Icon: BookOpen,
        className: "bg-cyan-50 text-cyan-700 border-cyan-100",
      };
    case "issue_rejected":
    case "return_rejected":
      return {
        Icon: AlertTriangle,
        className: "bg-red-50 text-red-600 border-red-100",
      };
    case "return_requested":
    case "book_returned":
      return {
        Icon: RotateCcw,
        className: "bg-emerald-50 text-emerald-700 border-emerald-100",
      };
    case "book_overdue":
      return {
        Icon: AlertTriangle,
        className: "bg-red-50 text-red-600 border-red-100",
      };
    case "fine_paid":
      return {
        Icon: IndianRupee,
        className: "bg-emerald-50 text-emerald-700 border-emerald-100",
      };
    case "fine_waived":
      return {
        Icon: BadgeCheck,
        className: "bg-cyan-50 text-cyan-700 border-cyan-100",
      };
    default:
      return {
        Icon: Bell,
        className: "bg-slate-50 text-slate-600 border-slate-200",
      };
  }
};

function Header({
  title = "Dashboard",
  onMenuClick,
  showSearch = false,
  searchValue = "",
  onSearchChange,
  userName = "User",
  userEmail = "",
  role = "student",
  onLogout,
}) {
  const navigate = useNavigate();

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const fetchNotifications = useCallback(async (silent = true) => {
    try {
      if (!silent) {
        setLoadingNotifs(true);
      }

      const response = await API.get("/notifications");
      if (response.data?.success) {
        setNotifications(response.data.notifications || []);
        setUnreadCount(Number(response.data.unreadCount || 0));
      }
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    } finally {
      if (!silent) {
        setLoadingNotifs(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      try {
        const response = await API.get("/notifications");
        if (active && response.data?.success) {
          setNotifications(response.data.notifications || []);
          setUnreadCount(Number(response.data.unreadCount || 0));
        }
      } catch (error) {
        console.error("Failed to fetch notifications:", error);
      }
    };

    loadInitial();

    const intervalId = setInterval(() => {
      fetchNotifications(true);
    }, 30000);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotificationsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
        setProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleToggleNotifications = () => {
    const nextOpen = !notificationsOpen;
    setNotificationsOpen(nextOpen);
    setProfileOpen(false);

    if (nextOpen) {
      fetchNotifications(notifications.length > 0);
    }
  };

  const handleNotificationClick = async (item) => {
    if (!item.isRead) {
      try {
        const response = await API.put(`/notifications/${item._id}/read`);
        if (response.data?.success) {
          setNotifications((prev) =>
            prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
          );
          setUnreadCount(Number(response.data.unreadCount ?? 0));
        }
      } catch (error) {
        console.error("Failed to mark notification read:", error);
      }
    }

    setNotificationsOpen(false);
    navigate(role === "admin" ? "/admin/borrows" : "/student/my-books");
  };

  const handleMarkAllRead = async () => {
    try {
      const response = await API.put("/notifications/read-all");
      if (response.data?.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch (error) {
      console.error("Failed to mark all notifications read:", error);
    }
  };

  const settingsPath =
    role === "admin" ? "/admin/settings" : "/student/settings";

  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-[#f8f7f4]/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        {/* Mobile menu */}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation"
          className="flex h-9 w-9 shrink-0 items-center justify-center text-slate-600 transition hover:bg-slate-200 lg:hidden"
        >
          <Menu size={20} />
        </button>

        <div className="min-w-0">
          <p className="truncate text-lg font-bold tracking-tight text-[#102022] sm:text-xl">
            {title}
          </p>

          <p className="hidden text-xs text-slate-500 sm:block">
            {role === "admin"
              ? "Manage your library operations"
              : "Manage your library activity"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        {/* Search */}
        {showSearch && (
          <div className="hidden items-center border border-slate-300 bg-white sm:flex">
            <Search size={16} className="ml-3 text-slate-400" />

            <input
              type="search"
              value={searchValue}
              onChange={(event) => onSearchChange?.(event.target.value)}
              placeholder="Search..."
              className="w-36 bg-transparent px-2.5 py-2 text-sm text-slate-700 outline-none placeholder:text-slate-400 lg:w-52"
            />
          </div>
        )}

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={handleToggleNotifications}
            aria-label="Notifications"
            aria-expanded={notificationsOpen}
            className="relative flex h-9 w-9 items-center justify-center text-slate-500 transition hover:bg-slate-200 hover:text-[#102022]"
          >
            <Bell size={18} strokeWidth={1.8} />

            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-700 px-1 text-[9px] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-80 border border-slate-200 bg-white shadow-xl sm:w-96">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#102022]">
                    Notifications
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {unreadCount > 0
                      ? `${unreadCount} unread`
                      : "You're all caught up"}
                  </p>
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 transition hover:text-cyan-900"
                  >
                    <CheckCheck size={13} />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {loadingNotifs ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-400">
                    Loading notifications...
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="px-4 py-10 text-center">
                    <Bell size={22} className="mx-auto text-slate-300" />
                    <p className="mt-2 text-xs font-semibold text-slate-700">
                      No notifications yet
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Book issues, returns, and overdue alerts will appear here.
                    </p>
                  </div>
                ) : (
                  notifications.map((item) => {
                    const { Icon, className } = getNotificationIcon(item.type);

                    return (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => handleNotificationClick(item)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                          !item.isRead ? "bg-cyan-50/40" : "bg-white"
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border ${className}`}
                        >
                          <Icon size={14} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-semibold text-[#102022]">
                              {item.title}
                            </p>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>

                          <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
                            {item.message}
                          </p>
                        </div>

                        {!item.isRead && (
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-cyan-600" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div
          className="relative border-l border-slate-200 pl-2 sm:pl-4"
          ref={profileRef}
        >
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            aria-expanded={profileOpen}
            className="flex items-center gap-2 py-1 pr-1 transition hover:opacity-85"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#102022] text-xs font-bold text-cyan-300">
              {userName.charAt(0).toUpperCase()}
            </div>

            <div className="hidden min-w-0 text-left lg:block">
              <p className="max-w-32 truncate text-sm font-semibold text-[#102022]">
                {userName}
              </p>

              <p className="text-[11px] capitalize text-slate-500">{role}</p>
            </div>

            <ChevronDown
              size={14}
              className={`hidden text-slate-400 transition sm:block ${
                profileOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-56 border border-slate-200 bg-white shadow-xl">
              <div className="border-b border-slate-100 px-4 py-3">
                <p className="truncate text-xs font-bold text-[#102022]">
                  {userName}
                </p>
                {userEmail && (
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    {userEmail}
                  </p>
                )}
                <span className="mt-2 inline-block bg-cyan-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-800">
                  {role === "admin" ? "Administrator" : "Student"}
                </span>
              </div>

              <div className="p-1">
                {role === "student" && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate("/student/profile");
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-[#102022]"
                  >
                    <UserRound size={14} className="text-slate-400" />
                    My Profile
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate(settingsPath);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-[#102022]"
                >
                  <Settings size={14} className="text-slate-400" />
                  Settings
                </button>
              </div>

              {onLogout && (
                <div className="border-t border-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout();
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-red-600 transition hover:bg-red-50"
                  >
                    <LogOut size={14} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Header;
