import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { IncomeSplit, IncomeSplitMove } from './income-split';
import { IncomeSplitGateway } from './income-split-gateway';

const INCOME_SPLIT_URL = '/api/income-split';

/** The income split stored by the Orbit API. */
@Injectable()
export class HttpIncomeSplitGateway extends IncomeSplitGateway {
  private readonly httpClient = inject(HttpClient);

  override get(): Observable<IncomeSplit> {
    return this.httpClient.get<IncomeSplit>(INCOME_SPLIT_URL);
  }

  override save(split: IncomeSplit): Observable<IncomeSplit> {
    return this.httpClient.put<IncomeSplit>(INCOME_SPLIT_URL, split);
  }

  override listMoves(month: string): Observable<readonly IncomeSplitMove[]> {
    return this.httpClient.get<readonly IncomeSplitMove[]>(`${INCOME_SPLIT_URL}/moves`, {
      params: { month },
    });
  }

  override saveMove(move: IncomeSplitMove): Observable<IncomeSplitMove> {
    const { month, fromPartId, toPartId, amountCents } = move;
    return this.httpClient.put<IncomeSplitMove>(`${INCOME_SPLIT_URL}/moves/${move.id}`, {
      month,
      fromPartId,
      toPartId,
      amountCents,
    });
  }

  override removeMove(id: string): Observable<void> {
    return this.httpClient.delete<void>(`${INCOME_SPLIT_URL}/moves/${id}`);
  }
}
