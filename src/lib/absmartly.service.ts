import { Inject, Injectable, OnDestroy, Optional, signal } from '@angular/core';
import absmartly from '@absmartly/javascript-sdk';
import { Context, SDK } from '@absmartly/javascript-sdk';
import {
  ABSMARTLY_CONFIG,
  ABSMARTLY_CONTEXT,
  ABSmartlyConfig,
  ABSmartlyContextOptions,
} from './absmartly.types.js';

@Injectable()
export class ABSmartlyService implements OnDestroy {
  private sdk!: SDK;
  private context!: Context;
  // A context handed in through ABSMARTLY_CONTEXT belongs to the caller; the
  // service only finalizes contexts it created itself.
  private ownsContext = true;

  readonly ready = signal(false);
  readonly failed = signal(false);
  readonly loading = signal(true);
  readonly error = signal<Error | null>(null);

  constructor(
    @Inject(ABSMARTLY_CONFIG) private config: ABSmartlyConfig,
    @Optional() @Inject(ABSMARTLY_CONTEXT) existingContext: Context | null,
  ) {
    if (existingContext) {
      this.sdk = this.resolveOwningSDK(existingContext) ?? this.createSDK(config);
      this.context = existingContext;
      this.ownsContext = false;
      this.initializeState();
      return;
    }

    this.sdk = this.createSDK(config);

    this.context = this.sdk.createContext(
      { units: config.units },
      {
        publishDelay: config.publishDelay ?? -1,
        refreshPeriod: config.refreshPeriod ?? 0,
      },
    );

    this.initializeState();
  }

  private resolveOwningSDK(context: Context): SDK | undefined {
    const ctx = context as any;
    return ctx.getSDK?.() ?? ctx._sdk ?? undefined;
  }

  private createSDK(config: ABSmartlyConfig): SDK {
    return new absmartly.SDK({
      endpoint: config.endpoint,
      apiKey: config.apiKey,
      environment: config.environment,
      application: config.application,
      retries: config.retries ?? 5,
      timeout: config.timeout ?? 3000,
      eventLogger: config.eventLogger,
    });
  }

  // JS Context.ready() resolves (never rejects) even when the initial fetch
  // failed; failure is only visible through isFailed()/readyError(). The
  // readyError() accessor is absent from the 1.13.x releases this package
  // allows, so it is optional here.
  private failureOf(context: Context): Error | null {
    if (!context.isFailed()) {
      return null;
    }
    const e = (context as any).readyError?.();
    if (e instanceof Error) {
      return e;
    }
    return new Error(e ? String(e) : 'ABsmartly Context failed to initialize.');
  }

  private initializeState(): void {
    const context = this.context;
    const apply = (): void => {
      // A reset replaced the context while this one was still loading.
      if (context !== this.context) {
        return;
      }
      const failure = this.failureOf(context);
      this.ready.set(true);
      this.failed.set(failure !== null);
      this.error.set(failure);
      this.loading.set(false);
    };

    if (context.isReady()) {
      apply();
      return;
    }

    context.ready().then(apply, (e: unknown) => {
      if (context !== this.context) {
        return;
      }
      this.error.set(e instanceof Error ? e : new Error(String(e)));
      this.failed.set(true);
      this.loading.set(false);
    });
  }

  treatment(experimentName: string): number {
    return this.context.treatment(experimentName) ?? 0;
  }

  peek(experimentName: string): number {
    return this.context.peek(experimentName) ?? 0;
  }

  variableValue<T = string>(key: string, defaultValue: T): T {
    return this.context.variableValue(key, defaultValue as any) as T;
  }

  peekVariableValue<T = string>(key: string, defaultValue: T): T {
    return this.context.peekVariableValue(key, defaultValue as any) as T;
  }

  variableKeys(): Record<string, unknown[]> {
    return this.context.variableKeys();
  }

  track(goalName: string, properties?: Record<string, unknown>): void {
    this.context.track(goalName, properties);
  }

  attribute(name: string, value: unknown): void {
    this.context.attribute(name, value);
  }

  attributes(attrs: Record<string, unknown>): void {
    this.context.attributes(attrs);
  }

  getAttribute(name: string): unknown {
    return this.context.getAttribute(name);
  }

  override(experimentName: string, variant: number): void {
    this.context.override(experimentName, variant);
  }

  customAssignment(experimentName: string, variant: number): void {
    this.context.customAssignment(experimentName, variant);
  }

  customFieldValue(experimentName: string, fieldName: string): unknown {
    return this.context.customFieldValue(experimentName, fieldName);
  }

  customFieldKeys(): string[] {
    return this.context.customFieldKeys();
  }

  customFieldValueType(experimentName: string, fieldName: string): string | null {
    return this.context.customFieldValueType(experimentName, fieldName);
  }

  setUnit(type: string, uid: string | number): void {
    this.context.unit(type, uid);
  }

  getUnit(type: string): string | number | undefined {
    return this.context.getUnit(type);
  }

  async publish(): Promise<void> {
    await this.context.publish();
  }

  async finalize(): Promise<void> {
    await this.context.finalize();
  }

  async refresh(): Promise<void> {
    await this.context.refresh();
  }

  async resetContext(
    units: Record<string, string>,
    options?: ABSmartlyContextOptions,
  ): Promise<void> {
    try {
      await this.context.ready();
      const contextData = this.context.data();
      if (!this.context.isFinalized()) {
        await this.context.finalize();
      }

      this.context = this.sdk.createContextWith(
        { units },
        contextData,
        {
          publishDelay: options?.publishDelay ?? this.config.publishDelay ?? -1,
          refreshPeriod: options?.refreshPeriod ?? this.config.refreshPeriod ?? 0,
        },
      );

      this.ownsContext = true;
      this.ready.set(this.context.isReady());
      this.failed.set(false);
      this.loading.set(!this.context.isReady());
      this.error.set(null);

      this.initializeState();
    } catch (e: unknown) {
      const err = e instanceof Error ? e : new Error(String(e));
      this.error.set(err);
      throw err;
    }
  }

  isReady(): boolean {
    return this.context.isReady();
  }

  isFailed(): boolean {
    return this.context.isFailed();
  }

  isFinalized(): boolean {
    return this.context.isFinalized();
  }

  pending(): number {
    return this.context.pending();
  }

  experiments(): string[] | undefined {
    return this.context.experiments();
  }

  data(): unknown {
    return this.context.data();
  }

  getContext(): Context {
    return this.context;
  }

  getSDK(): SDK {
    return this.sdk;
  }

  ngOnDestroy(): void {
    if (this.ownsContext && !this.context.isFinalized()) {
      Promise.resolve(this.context.finalize()).catch(() => {});
    }
  }
}
