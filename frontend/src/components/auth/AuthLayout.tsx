import { Heart } from 'lucide-react'
import type { ReactNode } from 'react'
import { Brand } from './Brand'

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="auth-layout">
      <section className="auth-story" aria-label="Samanvaya wedding planning">
        <img
          className="auth-story-image"
          src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1800&q=85"
          alt=""
          fetchPriority="high"
        />
        <div className="auth-story-overlay" />
        <div className="story-top">
          <Brand light />
          <span className="story-edition">THE ART OF CELEBRATION</span>
        </div>
        <div className="story-copy">
          <span className="eyebrow"><Heart size={13} fill="currentColor" /> MADE FOR YOUR MOMENT</span>
          <h1>Plan your perfect wedding celebration with confidence.</h1>
          <p>Every thoughtful detail, beautifully brought together.</p>
        </div>
        <div className="story-caption">
          <span className="caption-line" />
          <span>Thoughtfully planned. Unforgettable by nature.</span>
        </div>
      </section>
      <section className="auth-main">
        <div className="auth-main-top">
          <Brand />
          <span className="organiser-note">A calmer way to plan</span>
        </div>
        <div className="auth-card-wrap">{children}</div>
        <p className="auth-legal-note">
          Made with care for the people bringing everyone together.
        </p>
      </section>
    </main>
  )
}
