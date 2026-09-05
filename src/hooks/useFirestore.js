import { useState, useEffect } from 'react'
import { collection, query, doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'

// Generic real-time listener for a Firestore collection
export function useCollection(colPath, queryConstraints = []) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let q
    const colRef = collection(db, colPath)
    if (queryConstraints.length > 0) {
      q = query(colRef, ...queryConstraints)
    } else {
      q = colRef
    }

    const unsub = onSnapshot(q,
      (snap) => {
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        setData(docs)
        setLoading(false)
      },
      (err) => {
        console.error(`Error in useCollection(${colPath}):`, err)
        setError(err)
        setLoading(false)
      }
    )
    return unsub
  }, [colPath])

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
