import { useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";
import Header from "../components/layout/Header";
import { useAuth } from "../context/AuthContext";

function StudentLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const { user, logout } = useAuth();

  const pageTitles = {
    "/student/dashboard": "Dashboard",
    "/student/books": "Browse Books",
    "/student/my-books": "My Books",
    "/student/profile": "Profile",
    "/student/settings": "Settings",
  };

  const title = pageTitles[location.pathname] || "Libryo";

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate("/login");
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-[#f8f7f4]">
      {/* FIXED SIDEBAR */}
      <Sidebar
        role="student"
        userName={user?.name || "Student"}
        userEmail={user?.email || ""}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={handleLogout}
      />

      {/* MAIN SCREEN */}
      <div className="flex h-screen min-w-0 flex-col lg:pl-[270px]">
        {/* HEADER */}
        <div className="shrink-0">
          <Header
            title={title}
            role="student"
            userName={user?.name || "Student"}
            userEmail={user?.email || ""}
            onMenuClick={() => setSidebarOpen(true)}
            onLogout={handleLogout}
          />
        </div>

        {/* ONLY THIS AREA SCROLLS */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="px-4 py-6 sm:px-6 lg:px-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

export default StudentLayout;