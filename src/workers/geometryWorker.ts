import * as THREE from 'three';
import { FlowerParams, MeshResolution, NozzleDiameter, PrintabilityReport } from '../types/flower';
import { StemParams } from '../types/stem';
import { VaseParams } from '../types/vase';
import { generateFlower } from '../geometry/flowerGenerator';
import { generateStem } from '../geometry/stemGenerator';
import { generateVase } from '../geometry/vaseGenerator';
import { generateConnectorPin } from '../geometry/pinGenerator';

export interface SerializedGeometryBuffers {
  position: Float32Array;
  normal: Float32Array;
  color?: Float32Array;
}

export type GeometryWorkerRequest =
  | {
      type: 'flower';
      requestId: number;
      flowerParams: FlowerParams;
    }
  | {
      type: 'stem';
      requestId: number;
      stemParams: StemParams;
      flowerParams: FlowerParams;
      forceUpright: boolean;
    }
  | {
      type: 'vase';
      requestId: number;
      vaseParams: VaseParams;
    }
  | {
      type: 'pin';
      requestId: number;
      flowerParams: FlowerParams;
      snapToleranceMm: number;
      nozzleDiameter: NozzleDiameter;
      resolution: MeshResolution;
    };

export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type GeometryWorkerPayload = DistributiveOmit<GeometryWorkerRequest, 'requestId'>;

export type GeometryWorkerResponse =
  | {
      type: 'flower';
      requestId: number;
      buffers: SerializedGeometryBuffers;
      report: PrintabilityReport;
    }
  | {
      type: 'stem';
      requestId: number;
      buffers: SerializedGeometryBuffers;
      report: PrintabilityReport;
      uprightLengthMm: number;
      collarRadiusMm: number;
      collarPosition: [number, number, number];
      collarRotation: [number, number, number];
    }
  | {
      type: 'vase';
      requestId: number;
      buffers: SerializedGeometryBuffers;
      report: PrintabilityReport;
      neckInnerRadiusMm: number;
      heightMm: number;
      innerProfileR: number[];
    }
  | {
      type: 'pin';
      requestId: number;
      buffers: SerializedGeometryBuffers;
      report: PrintabilityReport;
      pegRadiusMm: number;
      totalLengthMm: number;
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };

function extractTransferableBuffers(geometry: THREE.BufferGeometry): {
  buffers: SerializedGeometryBuffers;
  transferables: Transferable[];
} {
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const colorAttr = geometry.getAttribute('color');

  const position =
    posAttr.array instanceof Float32Array ? posAttr.array : new Float32Array(posAttr.array);
  const normal =
    normAttr.array instanceof Float32Array ? normAttr.array : new Float32Array(normAttr.array);

  const transferables: Transferable[] = [position.buffer, normal.buffer];
  const buffers: SerializedGeometryBuffers = { position, normal };

  if (colorAttr) {
    const color =
      colorAttr.array instanceof Float32Array
        ? colorAttr.array
        : new Float32Array(colorAttr.array);
    buffers.color = color;
    transferables.push(color.buffer);
  }

  geometry.dispose();
  return { buffers, transferables };
}

self.onmessage = (event: MessageEvent<GeometryWorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'flower') {
      const result = generateFlower(req.flowerParams);
      const { buffers, transferables } = extractTransferableBuffers(result.geometry);
      const response: GeometryWorkerResponse = {
        type: 'flower',
        requestId: req.requestId,
        buffers,
        report: result.report,
      };
      self.postMessage(response, { transfer: transferables });
    } else if (req.type === 'stem') {
      const result = generateStem(req.stemParams, req.flowerParams, req.forceUpright);
      const { buffers, transferables } = extractTransferableBuffers(result.geometry);
      const response: GeometryWorkerResponse = {
        type: 'stem',
        requestId: req.requestId,
        buffers,
        report: result.report,
        uprightLengthMm: result.uprightLengthMm,
        collarRadiusMm: result.collarRadiusMm,
        collarPosition: result.collarPosition,
        collarRotation: result.collarRotation,
      };
      self.postMessage(response, { transfer: transferables });
    } else if (req.type === 'vase') {
      const result = generateVase(req.vaseParams);
      const { buffers, transferables } = extractTransferableBuffers(result.geometry);
      const response: GeometryWorkerResponse = {
        type: 'vase',
        requestId: req.requestId,
        buffers,
        report: result.report,
        neckInnerRadiusMm: result.neckInnerRadiusMm,
        heightMm: result.heightMm,
        innerProfileR: result.innerProfileR,
      };
      self.postMessage(response, { transfer: transferables });
    } else if (req.type === 'pin') {
      const result = generateConnectorPin(
        req.flowerParams,
        req.snapToleranceMm,
        req.nozzleDiameter,
        req.resolution
      );
      const { buffers, transferables } = extractTransferableBuffers(result.geometry);
      const response: GeometryWorkerResponse = {
        type: 'pin',
        requestId: req.requestId,
        buffers,
        report: result.report,
        pegRadiusMm: result.pegRadiusMm,
        totalLengthMm: result.totalLengthMm,
      };
      self.postMessage(response, { transfer: transferables });
    }
  } catch (err) {
    const response: GeometryWorkerResponse = {
      type: 'error',
      requestId: req.requestId,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
