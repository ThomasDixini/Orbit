import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { BlockOutcomesGateway } from './block-outcomes-gateway';
import { BlockAdvance, BlockExtension, BlockOutcome } from './day-plan';

/** Block outcomes stored by the Orbit API. */
@Injectable()
export class HttpBlockOutcomesGateway extends BlockOutcomesGateway {
  private readonly httpClient = inject(HttpClient);

  override list(isoDay: string): Observable<readonly BlockOutcome[]> {
    return this.httpClient.get<readonly BlockOutcome[]>('/api/block-outcomes', {
      params: { date: isoDay },
    });
  }

  override record(isoDay: string, outcome: BlockOutcome): Observable<BlockOutcome> {
    return this.httpClient.put<BlockOutcome>(
      outcomeUrl(isoDay, outcome.routineId, outcome.blockId),
      { outcome: outcome.outcome, at: outcome.at },
    );
  }

  override undo(isoDay: string, routineId: string, blockId: string): Observable<void> {
    return this.httpClient.delete<void>(outcomeUrl(isoDay, routineId, blockId));
  }

  override listExtensions(isoDay: string): Observable<readonly BlockExtension[]> {
    return this.httpClient.get<readonly BlockExtension[]>('/api/block-extensions', {
      params: { date: isoDay },
    });
  }

  override extend(isoDay: string, extension: BlockExtension): Observable<BlockExtension> {
    return this.httpClient.put<BlockExtension>(
      extensionUrl(isoDay, extension.routineId, extension.blockId),
      { minutes: extension.minutes },
    );
  }

  override removeExtension(isoDay: string, routineId: string, blockId: string): Observable<void> {
    return this.httpClient.delete<void>(extensionUrl(isoDay, routineId, blockId));
  }

  override listAdvances(isoDay: string): Observable<readonly BlockAdvance[]> {
    return this.httpClient.get<readonly BlockAdvance[]>('/api/block-advances', {
      params: { date: isoDay },
    });
  }

  override advance(isoDay: string, advance: BlockAdvance): Observable<BlockAdvance> {
    return this.httpClient.put<BlockAdvance>(
      advanceUrl(isoDay, advance.routineId, advance.blockId),
      { minutes: advance.minutes },
    );
  }

  override removeAdvance(isoDay: string, routineId: string, blockId: string): Observable<void> {
    return this.httpClient.delete<void>(advanceUrl(isoDay, routineId, blockId));
  }
}

function advanceUrl(isoDay: string, routineId: string, blockId: string): string {
  return `${outcomeUrl(isoDay, routineId, blockId)}/advance`;
}

function extensionUrl(isoDay: string, routineId: string, blockId: string): string {
  return `${outcomeUrl(isoDay, routineId, blockId)}/extension`;
}

function outcomeUrl(isoDay: string, routineId: string, blockId: string): string {
  const path = [routineId, 'days', isoDay, 'blocks', blockId].map(encodeURIComponent).join('/');
  return `/api/routines/${path}`;
}
