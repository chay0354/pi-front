import {Title} from './Title';
import {InputBox} from './InputBox';
import {TextAreaBox} from './TextAreaBox';
import {PhoneInput} from './PhoneInput';
import {uploadProjectWording} from '../lib/publishRules';
import styles from './fields.module.css';

export const AddressDetails = ({
  address,
  setAddress,
  phone,
  setPhone,
  description,
  setDescription,
  subscriptionType = null,
}) => (
  <div dir="rtl" className={styles.plainSection}>
    <Title text={uploadProjectWording('פרטי כתובת הפרויקט', subscriptionType)} />

    <InputBox
      value={address}
      setValue={setAddress}
      title={uploadProjectWording('כתובת הפרויקט', subscriptionType)}
      required
      placeholder="הזן עיר, רחוב ומספר"
    />

    <PhoneInput phone={phone} setPhone={setPhone} />

    <TextAreaBox value={description} setValue={setDescription} title="תיאור" required placeholder="כתוב תיאור" />
  </div>
);
