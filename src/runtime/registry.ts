import type { RuntimeName } from '@/types/recipe'
import type { DeviceProfile } from '@/types/device'
import type { RuntimeProvider, Capabilities } from './provider'

export interface RuntimeSelection {
  provider: RuntimeProvider
  reason: string
}

export class RuntimeRegistry {
  private providers: Map<RuntimeName, RuntimeProvider> = new Map()
  private deviceProfile: DeviceProfile | null = null
  private cachedCapabilities: Map<RuntimeName, Capabilities> = new Map()

  /**
   * Register a runtime provider
   */
  register(provider: RuntimeProvider): void {
    this.providers.set(provider.name, provider)
  }

  /**
   * Unregister a runtime provider
   */
  unregister(name: RuntimeName): void {
    this.providers.delete(name)
  }

  /**
   * Get a specific provider by name
   */
  getProvider(name: RuntimeName): RuntimeProvider | undefined {
    return this.providers.get(name)
  }

  /**
   * Get all registered provider names
   */
  getProviderNames(): RuntimeName[] {
    return Array.from(this.providers.keys())
  }

  /**
   * Set the device profile for auto selection
   */
  setDeviceProfile(profile: DeviceProfile | null): void {
    this.deviceProfile = profile
  }

  /**
   * Get capabilities for all providers
   */
  async getAllCapabilities(): Promise<Map<RuntimeName, Capabilities>> {
    for (const [name, provider] of this.providers) {
      if (!this.cachedCapabilities.has(name)) {
        try {
          const caps = await provider.detectCapabilities()
          this.cachedCapabilities.set(name, caps)
        } catch (e) {
          this.cachedCapabilities.set(name, {
            webgpu: false,
            wasm: false,
            notes: [`Failed to detect: ${e}`]
          })
        }
      }
    }
    return this.cachedCapabilities
  }

  /**
   * Select the best runtime for a model based on device profile and capabilities
   */
  async selectRuntime(
    modelId: string,
    override?: RuntimeName | null
  ): Promise<RuntimeSelection | null> {
    // If override is specified, use it directly
    if (override) {
      const provider = this.providers.get(override)
      if (provider) {
        const canLoad = await provider.canLoad(modelId)
        if (canLoad) {
          return {
            provider,
            reason: `Manual override: ${override}`
          }
        }
        // Fall through to auto selection if override can't load
      }
    }

    // Auto selection based on device profile
    if (this.deviceProfile) {
      const recommendation = this.deviceProfile.recommendation
      const defaultProvider = this.providers.get(recommendation.default_runtime)

      if (defaultProvider) {
        const canLoad = await defaultProvider.canLoad(modelId)
        if (canLoad) {
          return {
            provider: defaultProvider,
            reason: `Device profile recommendation: ${recommendation.default_runtime}`
          }
        }
      }
    }

    // Fallback: try each provider in order of preference
    const preferenceOrder: RuntimeName[] = ['webllm', 'transformersjs']

    for (const name of preferenceOrder) {
      const provider = this.providers.get(name)
      if (!provider) continue

      try {
        const caps = await provider.detectCapabilities()

        // Skip WebLLM if no WebGPU
        if (name === 'webllm' && !caps.webgpu) continue

        const canLoad = await provider.canLoad(modelId)
        if (canLoad) {
          return {
            provider,
            reason: `Auto selected: ${name} (fallback)`
          }
        }
      } catch {
        continue
      }
    }

    return null
  }

  /**
   * Clear cached capabilities (useful after benchmark)
   */
  clearCapabilitiesCache(): void {
    this.cachedCapabilities.clear()
  }
}

// Singleton instance
let registryInstance: RuntimeRegistry | null = null

export function getRuntimeRegistry(): RuntimeRegistry {
  if (!registryInstance) {
    registryInstance = new RuntimeRegistry()
  }
  return registryInstance
}

export function resetRuntimeRegistry(): void {
  registryInstance = null
}
