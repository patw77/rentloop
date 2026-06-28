import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Building2, Users, Coins } from 'lucide-react'

const links = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/properties', icon: Building2, label: 'Properties' },
  { to: '/tenants', icon: Users, label: 'Tenants' },
  { to: '/payments', icon: Coins, label: 'Transactions' },
]

export default function Sidebar() {
  return (
    <>
      {/* Desktop sidebar — hidden below md */}
      <aside className="hidden md:flex w-52 min-h-screen bg-gray-50 border-r border-gray-200 flex-col">
        <nav className="flex-1 py-2">
          {links.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-4 py-2.5 text-sm transition-colors
                ${isActive
                  ? 'text-green-700 font-medium border-r-2 border-green-600 bg-white'
                  : 'text-gray-500 hover:text-gray-900 hover:bg-white'
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Mobile bottom tab bar — hidden on md and above */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 flex">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium transition-colors
              ${isActive ? 'text-green-600' : 'text-gray-400'}`
            }
          >
            <Icon size={22} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  )
}
