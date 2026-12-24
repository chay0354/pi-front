/**
 * Phone website: expo-av videos fill the box they are given, as in the app.
 *
 * The library's web version leaves the <video> at the clip's own size, so a
 * story ring or a preview showed only a corner of it.
 */
import * as React from 'react';
import OriginalExponentVideo from 'expo-av/build/ExponentVideo?original';

const FILL = {position: 'absolute', top: 0, left: 0, width: '100%', height: '100%'};

export default class ExponentVideo extends OriginalExponentVideo {
  render() {
    const video = super.render();
    const {resizeMode} = this.props;
    return React.cloneElement(video, {
      style: [
        video.props.style,
        FILL,
        {objectFit: resizeMode === 'stretch' ? 'fill' : resizeMode || 'contain'},
      ],
    });
  }
}
