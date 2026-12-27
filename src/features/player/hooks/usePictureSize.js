import { useState } from 'react';
import { userLS } from '../../../lib/storage.js';
import { notify } from '../../../lib/notify.js';

const NEXT = { fit: 'fill', fill: 'stretch', stretch: 'fit' };
const LABEL = { fit: 'Fit', fill: 'Fill', stretch: 'Stretch' };

// Picture size: fit (the whole picture), fill (cropped to the frame) or stretch. Remembered per user.
export function usePictureSize(user) {
  const [fit, setFit] = useState(() => { const f = userLS(user).get('fit', 'fit'); return f === 'fill' || f === 'stretch' ? f : 'fit'; });
  const cycle = () => { const n = NEXT[fit]; setFit(n); userLS(user).set('fit', n); notify('Picture: ' + LABEL[n]); };
  return { fit, cycle };
}
