type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const preferenceKey = 'grace-member-remember'
const sessionKey = 'grace-member'
const memberKeys = [
  sessionKey,
  sessionKey + '-code-verifier',
  sessionKey + '-user',
  sessionKey + '-demo',
]

export function createMemberStorage(tab: () => BrowserStorage, device: () => BrowserStorage) {
  function remembered() {
    try {
      return device().getItem(preferenceKey) === 'true'
    } catch {
      return false
    }
  }
  function clear() {
    // Clear only this app's member session, never admin credentials or other browser data.
    for (const getStorage of [tab, device]) {
      try {
        const storage = getStorage()
        for (const key of memberKeys) {
          storage.removeItem(key)
        }
        storage.removeItem(preferenceKey)
      } catch {
        /* Storage may be disabled or already unavailable. */
      }
    }
  }
  return {
    remembered,
    choose(remember: boolean) {
      // Verify availability before changing the preference or accepting a sign-in code.
      const storage = remember ? device() : tab()
      const probe = sessionKey + '-probe'
      try {
        storage.setItem(probe, '1')
        storage.removeItem(probe)
      } catch {
        throw new Error(
          'Browser storage is unavailable. Allow site storage or try another browser.',
        )
      }
      clear()
      if (remember) {
        device().setItem(preferenceKey, 'true')
      }
    },
    clear,
    getItem(key: string) {
      return (remembered() ? device() : tab()).getItem(key)
    },
    setItem(key: string, value: string) {
      const isPersistent = remembered()
      const activeStorage = isPersistent ? device() : tab()
      activeStorage.setItem(key, value)
      try {
        const inactiveStorage = isPersistent ? tab() : device()
        inactiveStorage.removeItem(key)
      } catch {
        /* inactive storage */
      }
    },
    removeItem(key: string) {
      for (const getStorage of [tab, device]) {
        try {
          getStorage().removeItem(key)
        } catch {
          /* unavailable storage */
        }
      }
      if (key === sessionKey) {
        try {
          device().removeItem(preferenceKey)
        } catch {
          /* unavailable storage */
        }
      }
    },
  }
}

export const memberStorage = createMemberStorage(
  () => sessionStorage,
  () => localStorage,
)
