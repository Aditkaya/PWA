import { create } from 'zustand'
import { authService } from '../services/auth.service'

interface User {
  id: number
  username: string
  name?: string
  nik?: string | null
  pekerjaan?: string | null
}

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  login: (u: string, p: string) => Promise<void>
  logout: () => void
}

export const useAuthStore = create<AuthState>((set) => {
  const storedToken = localStorage.getItem('token')
  const storedUser = localStorage.getItem('user')
  
  let parsedUser = null
  if (storedUser && storedUser !== 'undefined') {
    try {
      parsedUser = JSON.parse(storedUser)
    } catch (e) {
      console.error('Failed to parse user from localStorage', e)
    }
  }
  
  return {
    user: parsedUser,
    token: storedToken,
    isAuthenticated: !!storedToken,
    
    login: async (username, password) => {
      const response = await authService.login(username, password)
      const { token, user } = response.data
      
      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(user))
      
      set({ user, token, isAuthenticated: true })
    },
    
    logout: () => {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      set({ user: null, token: null, isAuthenticated: false })
    }
  }
})
