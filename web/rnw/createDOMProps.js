/**
 * Phone website: text direction like the iOS app (see preprocess.js).
 *
 * react-native-web marks every Text and TextInput with dir="auto". That lets the
 * content's language flip the element's own margins and alignment, which never
 * happens on a phone. Drop the attribute and keep only the bidi part.
 */
import createDOMProps from 'react-native-web/dist/modules/createDOMProps?original';
import StyleSheet from 'react-native-web/dist/exports/StyleSheet';

const styles = StyleSheet.create({
  plaintext: {unicodeBidi: 'plaintext'},
});

/** iOS never mirrors a field: textAlign on an input is the physical side. */
function inputStyle(style) {
  const flat = StyleSheet.flatten(style) || {};
  const align = flat.textAlign || 'right';
  return {
    textAlign:
      align === 'left' || align === 'right' ? `physical-${align}` : align,
  };
}

export default function createAppDOMProps(type, props, options) {
  let next = props;
  if (props && props.dir === 'auto') {
    next = {...props};
    delete next.dir;
    next.style = [styles.plaintext, props.style];
  }
  if (type === 'input' || type === 'textarea') {
    next = {...next, style: [next.style, inputStyle(next.style)]};
  }
  return createDOMProps(type, next, options);
}
