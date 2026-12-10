import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Check,
  IndianRupee,
  LockKeyhole,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import API from "../services/api";
import { useAuth } from "../context/AuthContext";

const PREFS_STORAGE_KEY = "libryo_notification_prefs";

const defaultPrefs = {
  issueAlerts: true,
  returnAlerts: true,
  overdueAlerts: true,
};

function Settings() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [dailyFineRate, setDailyFineRate] = useState("10");
  const [loadingRate, setLoadingRate] = useState(isAdmin);
  const [savingRate, setSavingRate] = useState(false);
  const [rateMessage, setRateMessage] = useState({ type: "", text: "" });

  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem(PREFS_STORAGE_KEY);
      return saved ? { ...defaultPrefs, ...JSON.parse(saved) } : defaultPrefs;
    } catch {
      return defaultPrefs;
    }
  });
  const [prefsSaved, setPrefsSaved] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;

    const fetchRate = async () => {
      try {
        setLoadingRate(true);
        const response = await API.get("/admin/dashboard");
        const rate = response.data?.stats?.dailyFineRate;
        if (rate) {
          setDailyFineRate(String(rate));
        }
      } catch (error) {
        console.error("Failed to fetch fine rate:", error);
      } finally {
        setLoadingRate(false);
      }
    };

    fetchRate();
  }, [isAdmin]);

  const handleSaveFineRate = async (event) => {
    event.preventDefault();
    const parsed = Number(dailyFineRate);

    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10000) {
      setRateMessage({
        type: "error",
        text: "Please enter a valid rate between ₹1 and ₹10,000 per day.",
      });
      return;
    }

    try {
      setSavingRate(true);
      setRateMessage({ type: "", text: "" });

      const response = await API.put("/admin/settings/fine-rate", {
        dailyFineRate: parsed,
      });

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to update daily fine rate"
        );
      }

      setDailyFineRate(String(response.data.dailyFineRate));
      setRateMessage({
        type: "success",
        text: `Daily overdue fine rate saved as ₹${response.data.dailyFineRate}/day.`,
      });
    } catch (error) {
      setRateMessage({
        type: "error",
        text:
          error.response?.data?.message ||
          error.message ||
          "Failed to update daily fine rate",
      });
    } finally {
      setSavingRate(false);
    }
  };

  const handleTogglePref = (key) => {
    setPrefs((prev) => {
      const updated = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota errors
      }
      return updated;
    });
    setPrefsSaved(true);
    setTimeout(() => setPrefsSaved(false), 2000);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <section className="border border-slate-200 bg-white px-5 py-6 sm:px-7">
        <div className="flex items-center gap-2 text-cyan-700">
          <SettingsIcon size={16} />
          <span className="text-[10px] font-bold uppercase tracking-[0.2em]">
            Preferences
          </span>
        </div>

        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#102022] sm:text-3xl">
          Settings
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Manage your account details, notification preferences, and{" "}
          {isAdmin ? "library fine configuration." : "security options."}
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Account Details */}
        <section className="border border-slate-200 bg-white">
          <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex h-9 w-9 items-center justify-center bg-cyan-50 text-cyan-700">
              <UserRound size={17} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#102022]">Account</h2>
              <p className="text-xs text-slate-400">
                Your signed-in Libryo profile
              </p>
            </div>
          </div>

          <div className="space-y-3 p-5 text-xs">
            <div className="flex items-center justify-between border border-slate-100 bg-slate-50 px-4 py-3">
              <span className="text-slate-500">Name</span>
              <span className="font-semibold text-[#102022]">
                {user?.name || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between border border-slate-100 bg-slate-50 px-4 py-3">
              <span className="text-slate-500">Email</span>
              <span className="font-semibold text-[#102022]">
                {user?.email || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between border border-slate-100 bg-slate-50 px-4 py-3">
              <span className="text-slate-500">Role</span>
              <span className="inline-flex items-center gap-1.5 font-semibold capitalize text-cyan-800">
                <ShieldCheck size={13} />
                {user?.role || "student"}
              </span>
            </div>
          </div>
        </section>

        {/* Security */}
        <section className="border border-slate-200 bg-white">
          <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex h-9 w-9 items-center justify-center bg-cyan-50 text-cyan-700">
              <LockKeyhole size={17} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#102022]">Security</h2>
              <p className="text-xs text-slate-400">
                Password and session protection
              </p>
            </div>
          </div>

          <div className="p-5">
            <p className="text-xs leading-6 text-slate-500">
              Need to update your password? Use the email-verified password
              reset flow to set a new password securely.
            </p>

            <button
              type="button"
              onClick={() => navigate("/forgot-password")}
              className="mt-4 inline-flex items-center gap-2 border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-[#102022] transition hover:border-cyan-300 hover:bg-cyan-50"
            >
              <LockKeyhole size={14} />
              Reset Password
            </button>
          </div>
        </section>

        {/* Admin Fine Rate Configuration */}
        {isAdmin && (
          <section className="border border-slate-200 bg-white lg:col-span-2">
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex h-9 w-9 items-center justify-center bg-cyan-50 text-cyan-700">
                <IndianRupee size={17} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#102022]">
                  Daily Overdue Fine Rate
                </h2>
                <p className="text-xs text-slate-400">
                  Set the daily fee charged for overdue books across the library
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveFineRate} className="p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="max-w-xs flex-1">
                  <label
                    htmlFor="settingsFineRate"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Rate per overdue day (₹)
                  </label>
                  <div className="flex items-center border border-slate-300 bg-white focus-within:border-cyan-700">
                    <span className="px-3 text-xs font-semibold text-slate-500">
                      ₹
                    </span>
                    <input
                      id="settingsFineRate"
                      type="number"
                      min="1"
                      max="10000"
                      step="1"
                      disabled={loadingRate || savingRate}
                      value={dailyFineRate}
                      onChange={(e) => setDailyFineRate(e.target.value)}
                      className="h-10 w-full pr-3 text-sm font-semibold text-slate-800 outline-none disabled:bg-slate-50"
                    />
                    <span className="border-l border-slate-200 px-3 text-xs text-slate-400">
                      / day
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loadingRate || savingRate}
                  className="inline-flex h-10 items-center justify-center gap-2 bg-[#102022] px-5 text-xs font-bold text-white transition hover:bg-cyan-800 disabled:opacity-60"
                >
                  <Save size={14} />
                  {savingRate ? "Saving..." : "Save Fine Rate"}
                </button>
              </div>

              {rateMessage.text && (
                <div
                  className={`mt-4 border px-4 py-2.5 text-xs font-medium ${
                    rateMessage.type === "error"
                      ? "border-red-200 bg-red-50 text-red-700"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {rateMessage.text}
                </div>
              )}
            </form>
          </section>
        )}

        {/* Notification Preferences */}
        <section className="border border-slate-200 bg-white lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center bg-cyan-50 text-cyan-700">
                <Bell size={17} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#102022]">
                  Notification Preferences
                </h2>
                <p className="text-xs text-slate-400">
                  Control which activity alerts appear in your notification center
                </p>
              </div>
            </div>

            {prefsSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <Check size={13} />
                Saved
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            <PreferenceRow
              title="Book Issue Alerts"
              description="Get notified when a book is borrowed or issued."
              checked={prefs.issueAlerts}
              onChange={() => handleTogglePref("issueAlerts")}
            />
            <PreferenceRow
              title="Book Return Alerts"
              description="Get notified when a borrowed book is returned."
              checked={prefs.returnAlerts}
              onChange={() => handleTogglePref("returnAlerts")}
            />
            <PreferenceRow
              title="Overdue & Fine Alerts"
              description="Receive alerts for overdue due dates, fine payments, and fee waivers."
              checked={prefs.overdueAlerts}
              onChange={() => handleTogglePref("overdueAlerts")}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function PreferenceRow({ title, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4">
      <div>
        <p className="text-xs font-semibold text-[#102022]">{title}</p>
        <p className="mt-0.5 text-xs text-slate-400">{description}</p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-cyan-700" : "bg-slate-200"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export default Settings;
