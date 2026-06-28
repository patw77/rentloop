import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ArrowLeft } from 'lucide-react'

export default function PrivacyPolicy() {
  const { user } = useAuth()
  const backTo = user ? '/' : '/login'

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-emerald-50">
      <div className="max-w-2xl mx-auto px-6 py-12">

        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline mb-8">
          <ArrowLeft size={14} /> {user ? 'Back to app' : 'Back to login'}
        </Link>

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Privacy Policy</h1>
        <p className="text-xs text-gray-400 mb-8">Last updated: June 28, 2026</p>

        <div className="space-y-8 text-sm text-gray-600 leading-relaxed">

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">What is RentLoop?</h2>
            <p>
              RentLoop is a personal portfolio project — a rental management web application built to demonstrate full-stack development skills. It is not a commercial product or paid service. This policy describes how data is handled within this project.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">What data is collected?</h2>
            <p>
              When you create an account, your email address is stored for authentication purposes. Any rental data you add — such as property addresses, tenant names, contact information, and payment records — is also stored. You choose what you enter; nothing is collected automatically beyond what's needed for the app to work.
            </p>
            <p className="mt-3">
              All data is stored in <span className="font-medium text-gray-700">Supabase</span>, a third-party backend service. Access is controlled so that only your account can read or modify your own data.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">How is my data used?</h2>
            <p>
              Your data is used solely to power the features you use in the app. It is never sold, shared with third parties, or used for advertising. No one other than you accesses your data, except as strictly necessary for authentication and basic app infrastructure (handled by Supabase).
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">Demo accounts</h2>
            <p>
              If you use the "Try Demo" feature, a temporary account is created with pre-filled sample data. This account and all its associated data are automatically and permanently deleted within approximately 3 hours. You can also delete it immediately by clicking "Exit Demo" or logging out.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">Your control</h2>
            <p>
              You can export all of your data at any time using the "Export all data" feature on the Account page. Your data belongs to you.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">Contact</h2>
            <p>
              For questions about this project or your data, reach out via GitHub:{' '}
              <a
                href="https://github.com/patw77"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline"
              >
                github.com/patw77
              </a>
            </p>
          </section>

        </div>
      </div>
    </div>
  )
}
