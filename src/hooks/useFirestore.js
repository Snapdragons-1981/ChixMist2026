import { useState, useEffect } from 'react'
import { collection, query, doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'

// Generic real-time listener for a Firestore collection
export function useCollection(colPath, queryConstraints = []) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    const colRef = collection(db, colPath)
    const q = queryConstraints.length > 0 ? query(colRef, ...queryConstraints) : colRef

    const unsub = onSnapshot(q,
      (snap) => {
        if (cancelled) return
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        setData(docs)
        setLoading(false)
      },
      (err) => {
        if (cancelled) return
        console.error(`Error in useCollection(${colPath}):`, err)
        setError(err)
        setLoading(false)
      }
    )
    return () => { cancelled = true; unsub() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colPath, ...queryConstraints])

  return { data, loading, error }
}

// Real-time listener for a single document
export function useDocument(docPath) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!docPath || !docPath.includes('/')) { setLoading(false); return }
    const ref = doc(db, ...docPath.split('/'))
    const unsub = onSnapshot(ref, (snap) => {
      setData(snap.exists() ? { id: snap.id, ...snap.data() } : null)
      setLoading(false)
    })
    return unsub
  }, [docPath])

  return { data, loading }
}
