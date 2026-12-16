import Image from 'next/image'
import { ExternalLink } from 'lucide-react'

const SNAPCHAT_URL = 'https://snapchat.com/t/gtz4ar31'

// "Follow us on Snapchat" block shown right under the hero on the landing
// page (owner's request -- many customers miss the daily updates). The
// illustration already carries the text + username; both it and the button
// link to the Snapchat profile in a new tab.
export function SnapchatCTA() {
  return (
    <section className="bg-white px-4 py-12">
      <div className="mx-auto grid max-w-4xl items-center gap-8 md:grid-cols-2 md:gap-12">
        <a
          href={SNAPCHAT_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Følg oss på Snapchat (åpnes i ny fane)"
          className="mx-auto block w-full max-w-[280px] overflow-hidden rounded-2xl transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 md:max-w-xs"
        >
          <Image
            src="/illustration/snapchat-cta.webp"
            alt="Følg oss på Snapchat for daglige oppdateringer – Mathopenkattepensjonat"
            width={1254}
            height={1254}
            sizes="(min-width: 768px) 320px, 280px"
            className="h-auto w-full"
          />
        </a>
        <div className="space-y-4 text-center md:text-left">
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Følg hverdagen hos oss
          </h2>
          <p className="text-slate-600">
            Vi deler bilder og videoer av kattene hver dag på Snapchat. Har du
            katt på opphold, ser du hvordan den har det mens du er bortreist.
          </p>
          <p className="text-slate-600">
            Alle er hjertelig velkomne til å følge oss, også om du bare ønsker å
            se hvordan kattene har det hos oss!
          </p>
          <a
            href={SNAPCHAT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFC00] px-5 py-2.5 text-sm font-semibold text-black shadow-sm transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
          >
            Følg oss på Snapchat
            <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  )
}
