import React from "react";

type Props = {
  landId: string;
  price: number | string;
  owner: string;
  isOwner: boolean;
  onClose: () => void;
  onBuy: () => void;
};

const InfoBox: React.FC<Props> = ({
  landId,
  price,
  owner,
  isOwner,
  onClose,
  onBuy,
}) => {
  return (
    <div className="flex justify-center items-center overflow-x-hidden overflow-y-auto fixed inset-0 z-50 outline-none focus:outline-none bg-black/50">
      <div className="relative w-auto my-6 mx-auto max-w-md">
        <div className="border-0 rounded-lg shadow-lg relative flex flex-col w-full bg-white outline-none focus:outline-none">
          <div className="flex items-start justify-between p-5 border-b border-solid border-gray-300 rounded-t">
            <h3 className="text-2xl font-semibold text-black">
              Plot #{landId}
            </h3>
            <button
              className="bg-transparent border-0 text-black float-right"
              onClick={onClose}
            >
              <span className="text-black opacity-70 h-6 w-6 text-xl block bg-gray-200 rounded-full text-center leading-6">
                x
              </span>
            </button>
          </div>
          <div className="relative p-6 flex-auto">
            <p className="text-black mb-2">
              Owner:{" "}
              {owner && owner !== "0x0000000000000000000000000000000000000000"
                ? owner
                : "Unowned"}
            </p>
            <p className="text-black mb-2">Price: {price} ETH</p>
            {isOwner && (
              <p className="text-green-600 font-semibold">
                You own this plot
              </p>
            )}
          </div>
          <div className="flex items-center justify-end p-6 border-t border-solid border-gray-300 rounded-b">
            <button
              className="text-red-500 background-transparent font-bold uppercase px-6 py-2 text-sm outline-none focus:outline-none mr-1 mb-1"
              type="button"
              onClick={onClose}
            >
              Close
            </button>
            {!isOwner && (
              <button
                className="text-white bg-yellow-500 active:bg-yellow-700 font-bold uppercase text-sm px-6 py-3 rounded shadow hover:shadow-lg outline-none focus:outline-none mr-1 mb-1"
                type="button"
                onClick={onBuy}
              >
                Buy
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default InfoBox;
