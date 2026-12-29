import { powerMonitor } from "electron";
import { reconcileIndex } from "./reconcileIndexer";
import { FileRepository } from "../database/FileRepository";
import { WorkspacesRepository } from "../database/WorkspacesRepository";
import path from "path";
import logger from "../share/utils/mainLogger";

let timers = new Map<string, NodeJS.Timeout>();
const running = new Set<string>();

export function startReconcileScheduler(folder: string, fileRepository: FileRepository, workspacesRepository: WorkspacesRepository, intervalMinutes: number = 10 * 60 * 1000) {
    stopReconcileScheduler(folder);

    const timer = setInterval(() => {
        const idleTime = powerMonitor.getSystemIdleTime();
        if (idleTime < 2 * 60) return;

        runSafe(folder, fileRepository, workspacesRepository);
    }, intervalMinutes);

    logger.info(`[Reconcile] Scheduler started | workspace=${folder} check_interval=${intervalMinutes / 1000}s idle_threshold=120s`);

    timers.set(folder, timer);
}

async function runSafe(folder: string, fileRepository: FileRepository, workspacesRepository: WorkspacesRepository) {
    if (running.has(folder)) return;

    const current_workspaces = workspacesRepository.getAll().map(w => path.normalize(w.path));
    if (!current_workspaces.includes(path.normalize(folder))) {
        logger.info(`[Reconcile] Workspace removed, stopping scheduler | workspace=${folder}`);
        stopReconcileScheduler(folder);
        running.delete(folder);
        return;
    }

    running.add(folder);
    
    try {
        logger.info(`[Reconcile] Sync started | workspace=${folder}`);

        await reconcileIndex(folder, fileRepository);

    } catch (e: any) {
        logger.error(`[Reconcile] Failed | workspace=${folder} error=${e}`);
    } finally {
        running.delete(folder);
    }
}

export function stopReconcileScheduler(folder: string) {
    const t = timers.get(folder);
    if (t) clearInterval(t);
    timers.delete(folder);
}