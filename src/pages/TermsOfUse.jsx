import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ArrowLeft } from 'lucide-react'

export default function TermsOfUse() {
  const { user } = useAuth()
  const backTo = user ? '/' : '/login'

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-emerald-50">
      <div className="max-w-2xl mx-auto px-6 py-12">

        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline mb-8">
          <ArrowLeft size={14} /> {user ? 'Back to app' : 'Back to login'}
        </Link>

        <h1 className="text-2xl font-bold text-gray-900 mb-1">Terms of Use</h1>
        <p className="text-xs text-gray-400 mb-8">Last updated: June 28, 2026</p>

        <div className="space-y-8 text-sm text-gray-600 leading-relaxed">

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">Personal project</h2>
            <p>
              RentLoop is a personal portfolio project, provided as-is. There is no warranty, guarantee of uptime, data durability, or fitness for any particular purpose. Use it at your own discretion.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">Your responsibilities</h2>
            <p>
              You are responsible for the accuracy of data you enter and for keeping your login credentials secure. Avoid entering highly sensitive information you would not be comfortable losing in the event of a service disruption.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">Demo feature</h2>
            <p>
              The "Try Demo" feature creates a temporary account for evaluation purposes only. Demo data is not persisted long-term and is automatically deleted within approximately 3 hours. See the{' '}
              <Link to="/privacy" className="text-blue-600 hover:underline">Privacy Policy</Link>{' '}
              for details.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">Changes and availability</h2>
            <p>
              As an actively developed personal project, RentLoop may change, be updated, or be discontinued at any time without notice. There is no service-level agreement or commitment to long-term availability.
            </p>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900 mb-2">Contact</h2>
            <p>
              For any questions, reach out via GitHub:{' '}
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
