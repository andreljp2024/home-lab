import React from 'react';
import { painelFail2Ban } from '../services/Fail2BanService';

export default function Fail2BanModule() {
  return <iframe title="Monitor do Fail2Ban" src={painelFail2Ban}
    style={{width: '100%', height: '85vh', border: 0}} />;
}
