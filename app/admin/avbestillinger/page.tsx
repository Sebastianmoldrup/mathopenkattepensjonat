import { Suspense } from 'react'
import { adminGetCancellationList } from '@/lib/admin/cancellationActions'
import { AvbestillingerContent } from '@/components/admin/AvbestillingerContent'
import { Loader2 } from 'lucide-react'

async function CancellationsData() {
  const { entries, error } = await adminGetCancellationList()
  return <AvbestillingerContent entries={entries} loadError={error} />
}

export default function AvbestillingerPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Avbestillinger
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Avbestillinger gruppert etter dagen de ble avbestilt, nyeste først.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="flex h-48 items-center justify-center rounded-xl border bg-card">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <CancellationsData />
      </Suspense>
    </div>
  )
}
