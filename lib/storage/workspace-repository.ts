import { parseShareCodeInput } from "@/lib/share-code";
import type { TaskRepository } from "@/lib/storage/repository";
import {
  readShareSession,
  readViewMode,
  writeShareSession,
  writeViewMode,
  type ShareSession,
  type ViewMode,
} from "@/lib/storage/share-session";
import type { SharedSpaceTaskRepository } from "@/lib/storage/shared-space-repository";
import {
  toUserFacingError,
  type AnonAuth,
  type SupabaseTaskRepository,
} from "@/lib/storage/supabase-repository";
import type { CleaningTask, IsoDate, StorageMode, TaskInput } from "@/lib/types";

export interface ShareGateway {
  currentSpaceId(): Promise<string | null>;
  createSpace(copyPersonal: boolean): Promise<{ spaceId: string; code: string }>;
  joinSpace(code: string): Promise<{ spaceId: string }>;
  rotateCode(): Promise<{ code: string }>;
  leaveSpace(): Promise<void>;
}

export interface WorkspaceRepository extends TaskRepository {
  shareEnabled(): boolean;
  viewMode(): ViewMode;
  shareSession(): ShareSession | null;
  refreshShareState(): Promise<void>;
  createShare(copyPersonal: boolean): Promise<ShareSession>;
  joinShare(rawCode: string): Promise<ShareSession>;
  rotateShareCode(): Promise<ShareSession>;
  leaveShare(): Promise<void>;
  showPersonal(): Promise<CleaningTask[]>;
  showShared(): Promise<CleaningTask[]>;
}

export function isWorkspaceRepository(
  repository: TaskRepository,
): repository is WorkspaceRepository {
  return typeof (repository as WorkspaceRepository).shareEnabled === "function";
}

export class SupabaseWorkspaceRepository implements WorkspaceRepository {
  private mode: ViewMode;
  private session: ShareSession | null;

  constructor(
    private readonly storage: Storage | null,
    private readonly personal: SupabaseTaskRepository,
    private readonly shared: SharedSpaceTaskRepository,
    private readonly auth: AnonAuth,
    private readonly share: ShareGateway,
  ) {
    this.mode = readViewMode(storage);
    this.session = readShareSession(storage);
    if (this.session) this.shared.setSpaceId(this.session.spaceId);
  }

  shareEnabled(): boolean {
    return true;
  }

  viewMode(): ViewMode {
    return this.mode;
  }

  shareSession(): ShareSession | null {
    return this.session ? { ...this.session } : null;
  }

  storageMode(): StorageMode {
    return this.active().storageMode();
  }

  async list(): Promise<CleaningTask[]> {
    return this.active().list();
  }

  async reload(): Promise<CleaningTask[]> {
    if (this.mode === "shared") return this.shared.reload();
    return this.personal.reload();
  }

  async create(input: TaskInput): Promise<CleaningTask> {
    return this.active().create(input);
  }

  async update(id: string, input: TaskInput): Promise<CleaningTask> {
    return this.active().update(id, input);
  }

  async delete(id: string): Promise<void> {
    return this.active().delete(id);
  }

  async complete(id: string, cleanedOn: IsoDate): Promise<CleaningTask> {
    return this.active().complete(id, cleanedOn);
  }

  async refreshShareState(): Promise<void> {
    try {
      const userId = await this.auth.getSessionUserId();
      if (!userId) {
        this.mode = "personal";
        writeViewMode(this.storage, "personal");
        return;
      }
      const spaceId = await this.share.currentSpaceId();
      if (!spaceId) {
        this.clearShare();
        this.mode = "personal";
        writeViewMode(this.storage, "personal");
        return;
      }
      const code = this.session?.spaceId === spaceId ? this.session.code : null;
      this.session = { spaceId, code };
      writeShareSession(this.storage, this.session);
      this.shared.setSpaceId(spaceId);
      if (this.mode === "shared") {
        writeViewMode(this.storage, "shared");
      }
    } catch {
      // 参加状態の確認に失敗しても、いまの表示モードは維持する。
    }
  }

  async createShare(copyPersonal: boolean): Promise<ShareSession> {
    await this.personal.ensurePersonalCloud();
    try {
      const created = await this.share.createSpace(copyPersonal);
      return this.adoptShare(created.spaceId, created.code);
    } catch (error) {
      throw toUserFacingError(error);
    }
  }

  async joinShare(rawCode: string): Promise<ShareSession> {
    const parsed = parseShareCodeInput(rawCode);
    if (!parsed.ok) throw new Error(parsed.message);
    await this.personal.ensurePersonalCloud();
    try {
      const joined = await this.share.joinSpace(parsed.formatted);
      return this.adoptShare(joined.spaceId, parsed.formatted);
    } catch (error) {
      throw toUserFacingError(error);
    }
  }

  async rotateShareCode(): Promise<ShareSession> {
    if (!this.session) throw new Error("共有スペースに参加していません");
    await this.personal.ensurePersonalCloud();
    try {
      const rotated = await this.share.rotateCode();
      this.session = { spaceId: this.session.spaceId, code: rotated.code };
      writeShareSession(this.storage, this.session);
      return { ...this.session };
    } catch (error) {
      throw toUserFacingError(error);
    }
  }

  async leaveShare(): Promise<void> {
    await this.personal.ensurePersonalCloud();
    try {
      await this.share.leaveSpace();
    } catch (error) {
      throw toUserFacingError(error);
    }
    this.clearShare();
    this.mode = "personal";
    writeViewMode(this.storage, "personal");
  }

  async showPersonal(): Promise<CleaningTask[]> {
    this.mode = "personal";
    writeViewMode(this.storage, "personal");
    return this.personal.list();
  }

  async showShared(): Promise<CleaningTask[]> {
    if (!this.session) throw new Error("共有スペースに参加していません");
    this.mode = "shared";
    writeViewMode(this.storage, "shared");
    this.shared.setSpaceId(this.session.spaceId);
    return this.shared.reload();
  }

  private active(): TaskRepository {
    return this.mode === "shared" && this.session ? this.shared : this.personal;
  }

  private async adoptShare(spaceId: string, code: string): Promise<ShareSession> {
    this.session = { spaceId, code };
    writeShareSession(this.storage, this.session);
    this.shared.setSpaceId(spaceId);
    this.mode = "shared";
    writeViewMode(this.storage, "shared");
    await this.shared.reload();
    return { ...this.session };
  }

  private clearShare(): void {
    this.session = null;
    writeShareSession(this.storage, null);
    this.shared.setSpaceId(null);
    this.shared.clearCache();
  }
}
