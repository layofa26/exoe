import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type { SocialUserData, CompleteProfileData } from '../components/auth/SocialCompleteModal'

interface UseGoogleAuthOptions {
  onSuccess?: () => void
  onError?: (error: string) => void
}

export function useGoogleAuth(options?: UseGoogleAuthOptions) {
  const { loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [socialUser, setSocialUser] = useState<SocialUserData | null>(null)
  const [showSocialModal, setShowSocialModal] = useState(false)
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const [googleError, setGoogleError] = useState<string | null>(null)

  const handleAuthResult = useCallback(
    (authResult: any, token: string, isAccessToken: boolean) => {
      if (authResult.success) {
        if (authResult.needs_profile_completion && authResult.google_profile) {
          setSocialUser({
            provider: 'google',
            email: authResult.google_profile.email,
            fullName: authResult.google_profile.full_name || '',
            avatarUrl: authResult.google_profile.avatar_url,
            idToken: token,
          })
          setShowSocialModal(true)
          return
        }

        if (options?.onSuccess) {
          options.onSuccess()
        } else {
          navigate('/pro')
        }
      } else {
        const errorMsg = authResult.error || "Erreur d'authentification Google"
        setGoogleError(errorMsg)
        options?.onError?.(errorMsg)
      }
    },
    [navigate, options]
  )

  const triggerGoogleLogin = useCallback(() => {
    setGoogleError(null)
    setIsGoogleLoading(true)

    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

    if (!googleClientId) {
      const err = 'Client ID Google manquant. Vérifiez la configuration.'
      setGoogleError(err)
      setIsGoogleLoading(false)
      options?.onError?.(err)
      return
    }

    // 1. Essayer le TokenClient officiel Google (ouvre le vrai popup OAuth)
    if (typeof window !== 'undefined' && (window as any).google?.accounts?.oauth2) {
      try {
        const tokenClient = (window as any).google.accounts.oauth2.initTokenClient({
          client_id: googleClientId,
          scope: 'openid email profile',
          callback: async (tokenResponse: any) => {
            if (tokenResponse?.error) {
              setIsGoogleLoading(false)
              if (tokenResponse.error !== 'access_denied') {
                const err = `Erreur Google: ${tokenResponse.error}`
                setGoogleError(err)
                options?.onError?.(err)
              }
              return
            }

            if (tokenResponse?.access_token) {
              try {
                const authResult = await loginWithGoogle({ access_token: tokenResponse.access_token })
                handleAuthResult(authResult, tokenResponse.access_token, true)
              } catch (e: any) {
                console.error('Erreur loginWithGoogle:', e)
                const err = e?.message || "Erreur de connexion avec le serveur"
                setGoogleError(err)
                options?.onError?.(err)
              } finally {
                setIsGoogleLoading(false)
              }
            } else {
              setIsGoogleLoading(false)
            }
          },
        })
        tokenClient.requestAccessToken({ prompt: 'select_account' })
        return
      } catch (err: any) {
        console.error('Erreur TokenClient Google:', err)
      }
    }

    // 2. Fallback GIS One-Tap
    if (typeof window !== 'undefined' && (window as any).google?.accounts?.id) {
      try {
        (window as any).google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response: any) => {
            if (response?.credential) {
              try {
                const authResult = await loginWithGoogle({ id_token: response.credential })
                handleAuthResult(authResult, response.credential, false)
              } catch (e: any) {
                console.error('Erreur GIS Google:', e)
                const err = e?.message || "Erreur de connexion avec le serveur"
                setGoogleError(err)
                options?.onError?.(err)
              } finally {
                setIsGoogleLoading(false)
              }
            } else {
              setIsGoogleLoading(false)
            }
          },
        })
        (window as any).google.accounts.id.prompt((notification: any) => {
          if (notification?.isNotDisplayed() || notification?.isSkippedMoment()) {
            setIsGoogleLoading(false)
          }
        })
        return
      } catch (err: any) {
        console.error('Erreur GIS:', err)
      }
    }

    // Si le SDK n'a pas encore été chargé
    setIsGoogleLoading(false)
    const err = "Le service de connexion Google n'est pas encore prêt. Veuillez patienter quelques secondes ou rafraîchir la page."
    setGoogleError(err)
    options?.onError?.(err)
  }, [handleAuthResult, loginWithGoogle, options])

  const handleSocialComplete = useCallback(
    async (profileData: CompleteProfileData) => {
      if (!socialUser) {
        return { success: false, error: 'Données utilisateur manquantes' }
      }

      if (socialUser.provider === 'google' && socialUser.idToken) {
        const authResult = await loginWithGoogle({
          access_token: socialUser.idToken,
          id_token: socialUser.idToken,
          birth_date: profileData.birthDate,
          gender: profileData.gender,
          profession: profileData.profession,
          specialty: profileData.specialty,
        })

        if (authResult.success) {
          setShowSocialModal(false)
          if (options?.onSuccess) {
            options.onSuccess()
          } else {
            navigate('/pro')
          }
          return { success: true }
        } else {
          return { success: false, error: authResult.error || 'Erreur lors de la finalisation' }
        }
      }

      return { success: false, error: 'Fournisseur social non reconnu' }
    },
    [loginWithGoogle, navigate, options, socialUser]
  )

  return {
    socialUser,
    showSocialModal,
    setShowSocialModal,
    isGoogleLoading,
    googleError,
    setGoogleError,
    triggerGoogleLogin,
    handleSocialComplete,
  }
}
