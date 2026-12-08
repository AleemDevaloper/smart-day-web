import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Icon, type IconName } from "./Icon";
import InstallButton from "./InstallButton";

const tabs: { to: string; icon: IconName; label: string }[] = [
  { to: "/", icon: "home", label: "Home" },
  { to: "/add", icon: "list", label: "Tasks" },
  { to: "/contact", icon: "person", label: "Contact" },
  { to: "/profile", icon: "profile", label: "Profile" },
  { to: "/stats", icon: "chart", label: "Stats" },
];

export default function Shell() {
  const { pathname } = useLocation();
  const showTabs = tabs.some((tab) => tab.to === pathname);

  return (
    <div className="phone">
      <header className="app-topbar">
        <NavLink to="/" className="app-wordmark"><span className="brand-dot" />Smart Day</NavLink>
        <InstallButton />
      </header>
      <main className={showTabs ? "screen with-tabs" : "screen"}>
        <Outlet />
      </main>
      {showTabs && (
        <nav className="tabbar" aria-label="Main">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end
              className={({ isActive }) => (isActive ? "tab active" : "tab")}
              aria-label={tab.label}
            >
              <Icon name={tab.icon} />
              <span>{tab.label}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
