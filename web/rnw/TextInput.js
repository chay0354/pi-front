/**
 * Phone website: in the app the `textAlign` prop of a TextInput beats the one in
 * its style; react-native-web drops the prop.
 */
import React from 'react';
import RNWTextInput from 'react-native-web/dist/exports/TextInput/index?original';

const TextInput = React.forwardRef(({textAlign, style, ...props}, ref) => (
  <RNWTextInput
    {...props}
    ref={ref}
    style={textAlign ? [style, {textAlign}] : style}
  />
));
TextInput.displayName = 'TextInput';
TextInput.State = RNWTextInput.State;

export default TextInput;
