import type { CSSProperties } from 'react'

export function WelcomeCollage() {
  return (
    <>
      <aside className="welcome-sticker-collage welcome-sticker-collage--left" aria-hidden="true">
        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-145px', '--parallax-tilt': '-7deg' } as CSSProperties}>
          <span
            className="welcome-sticker welcome-sticker--portrait"
            style={{ '--swoop-x': '235px', '--swoop-y': '-48px', '--swoop-rot': '32deg', '--sticker-delay': '70ms' } as CSSProperties}
          >
            <img src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=520&q=85" alt="" />
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-210px', '--parallax-tilt': '9deg' } as CSSProperties}>
          <span
            className="welcome-sticker welcome-sticker--couple"
            style={{ '--swoop-x': '170px', '--swoop-y': '92px', '--swoop-rot': '22deg', '--sticker-delay': '290ms' } as CSSProperties}
          >
            <img src="https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=520&q=85" alt="" />
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-105px', '--parallax-tilt': '-5deg' } as CSSProperties}>
          <span
            className="welcome-sticker welcome-sticker--tablescape"
            style={{ '--swoop-x': '260px', '--swoop-y': '36px', '--swoop-rot': '28deg', '--sticker-delay': '180ms' } as CSSProperties}
          >
            <img src="https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=520&q=85" alt="" />
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-175px', '--parallax-tilt': '10deg' } as CSSProperties}>
          <span
            className="welcome-sticker welcome-sticker--seal"
            style={{ '--swoop-x': '195px', '--swoop-y': '118px', '--swoop-rot': '36deg', '--sticker-delay': '460ms' } as CSSProperties}
          >
            <span className="sticker-wax-seal">
              <span className="sticker-wax-inner">S</span>
            </span>
            <span className="sticker-seal-caption">Forever</span>
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-125px', '--parallax-tilt': '-9deg' } as CSSProperties}>
          <span
            className="welcome-doodle welcome-doodle--sprig"
            style={{ '--swoop-x': '155px', '--swoop-y': '-68px', '--swoop-rot': '24deg', '--sticker-delay': '350ms' } as CSSProperties}
          >
            <svg viewBox="0 0 110 130" fill="none">
              <path d="M26 118C32 82 54 46 84 14" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
              <path d="M40 88C24 85 16 74 17 63C28 63 39 73 40 88Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M44 82C60 83 71 75 74 64C62 61 50 69 44 82Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M56 58C42 54 35 43 38 32C49 34 57 44 56 58Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M62 50C77 52 87 44 90 33C79 30 68 38 62 50Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              <circle cx="88" cy="12" r="2.2" fill="currentColor" />
            </svg>
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-85px', '--parallax-tilt': '12deg' } as CSSProperties}>
          <span
            className="welcome-doodle welcome-doodle--sparkles"
            style={{ '--swoop-x': '220px', '--swoop-y': '72px', '--swoop-rot': '30deg', '--sticker-delay': '570ms' } as CSSProperties}
          >
            <svg viewBox="0 0 88 88" fill="none">
              <path d="M36 14C37 26 42 31 54 32C42 33 37 38 36 50C35 38 30 33 18 32C30 31 35 26 36 14Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
              <path d="M65 46C66 52 68 55 75 56C68 57 66 59 65 66C64 59 61 57 55 56C61 55 64 52 65 46Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
              <path d="M22 60C28 69 39 74 52 72" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="3 4" />
            </svg>
          </span>
        </div>
      </aside>

      <aside className="welcome-sticker-collage welcome-sticker-collage--right" aria-hidden="true">
        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-160px', '--parallax-tilt': '8deg' } as CSSProperties}>
          <span
            className="welcome-sticker welcome-sticker--bouquet"
            style={{ '--swoop-x': '240px', '--swoop-y': '-58px', '--swoop-rot': '30deg', '--sticker-delay': '120ms' } as CSSProperties}
          >
            <img src="https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=520&q=85" alt="" />
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-115px', '--parallax-tilt': '-8deg' } as CSSProperties}>
          <span
            className="welcome-sticker welcome-sticker--celebration"
            style={{ '--swoop-x': '180px', '--swoop-y': '82px', '--swoop-rot': '24deg', '--sticker-delay': '320ms' } as CSSProperties}
          >
            <img src="https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=520&q=85" alt="" />
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-195px', '--parallax-tilt': '6deg' } as CSSProperties}>
          <span
            className="welcome-sticker welcome-sticker--keepsake"
            style={{ '--swoop-x': '255px', '--swoop-y': '112px', '--swoop-rot': '34deg', '--sticker-delay': '440ms' } as CSSProperties}
          >
            <span className="keepsake-crest" aria-hidden="true">✿</span>
            <span className="keepsake-title">Save the Date</span>
            <span className="keepsake-line" />
            <span className="keepsake-sub">WITH LOVE & JOY</span>
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-135px', '--parallax-tilt': '-11deg' } as CSSProperties}>
          <span
            className="welcome-doodle welcome-doodle--rings"
            style={{ '--swoop-x': '155px', '--swoop-y': '-82px', '--swoop-rot': '22deg', '--sticker-delay': '220ms' } as CSSProperties}
          >
            <svg viewBox="0 0 112 80" fill="none">
              <circle cx="42" cy="44" r="21" stroke="currentColor" strokeWidth="1.45" />
              <circle cx="68" cy="44" r="21" stroke="currentColor" strokeWidth="1.45" />
              <path d="M42 15L46 21L42 25L38 21L42 15Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
              <path d="M25 22L27 26M58 17L57 21M79 19L76 23" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
            </svg>
          </span>
        </div>

        <div className="welcome-parallax-slot" style={{ '--parallax-depth': '-90px', '--parallax-tilt': '10deg' } as CSSProperties}>
          <span
            className="welcome-doodle welcome-doodle--ribbon"
            style={{ '--swoop-x': '215px', '--swoop-y': '48px', '--swoop-rot': '28deg', '--sticker-delay': '520ms' } as CSSProperties}
          >
            <svg viewBox="0 0 100 96" fill="none">
              <path d="M18 42C24 25 41 25 49 42C57 25 74 25 80 42C72 52 57 52 49 44C41 52 26 52 18 42Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
              <path d="M49 44C44 58 34 70 22 79" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
              <path d="M49 44C54 58 64 70 76 79" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
              <circle cx="49" cy="43" r="3.5" fill="currentColor" />
            </svg>
          </span>
        </div>
      </aside>
    </>
  )
}
